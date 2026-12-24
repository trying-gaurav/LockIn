#!/usr/bin/env python3
"""
Convert raw JEE Main / JEE Advanced PDFs from your Cloudflare R2 Worker into
LockkIn's fast, structured CBT paper format (matching `main/2026/02-apr-s1`):

  <out>/<exam>/<year>/<shift>/
    meta.json
    phy.json
    chem.json
    math.json
    image/
      q1.webp
      q2.webp
      ...

Once uploaded to the private R2 bucket `lockin-papers`, `/api/manifest`
auto-discovers every paper and LockkIn automatically switches it from
"Open Reader & OMR Mock" to the blue "Start CBT Exam" button!

Install dependencies on your Mac:
  pip3 install pymupdf pillow

Examples:
  # Convert a single paper directly from your Worker:
  python3 scripts/convert_r2_pdfs_to_cbt.py --slug jee-main-2026-apr-05-s1

  # Convert a single local PDF:
  python3 scripts/convert_r2_pdfs_to_cbt.py \
      --pdf ~/Downloads/2026_05_apr_s1.pdf \
      --id main/2026/05-apr-s1 \
      --date "05 Apr" \
      --shift "Shift 1"

  # Batch-convert all JEE Main PDFs listed in your Worker manifest:
  python3 scripts/convert_r2_pdfs_to_cbt.py --exam main --all

  # Upload one converted paper to R2 via wrangler:
  python3 scripts/convert_r2_pdfs_to_cbt.py --slug jee-main-2026-apr-05-s1 --upload
"""

from __future__ import annotations

import argparse
import io
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import fitz  # PyMuPDF
except ImportError:
    print("Missing dependency: pymupdf. Run: pip3 install pymupdf pillow", file=sys.stderr)
    sys.exit(1)

try:
    from PIL import Image, ImageChops
except ImportError:
    print("Missing dependency: pillow. Run: pip3 install pymupdf pillow", file=sys.stderr)
    sys.exit(1)


DEFAULT_WORKER_URL = "https://lockin-papers-worker.zerotukka.workers.dev"
DEFAULT_BUCKET = "lockin-papers"

MONTH_MAP = {
    "jan": "Jan",
    "feb": "Feb",
    "mar": "Mar",
    "apr": "Apr",
    "may": "May",
    "jun": "Jun",
    "jul": "Jul",
    "aug": "Aug",
    "sep": "Sep",
    "oct": "Oct",
    "nov": "Nov",
    "dec": "Dec",
}

Q_HEADER_RE = re.compile(
    r"Question\s*Number\s*:\s*(\d+)\s*Question\s*Id\s*:\s*(\d+)",
    re.IGNORECASE,
)
Q_TYPE_RE = re.compile(r"Question\s*Type\s*:\s*([A-Za-z]+)", re.IGNORECASE)
TCS_META_TAIL_RE = re.compile(r"Correct\s*Marks\s*:\s*\d+\s*Wrong\s*Marks\s*:\s*\d+", re.IGNORECASE)
ANSWER_BANNER_RE = re.compile(
    r"^\s*(?:correct\s+answer|official\s+answer|answer\s*key|ans(?:wer)?)\s*[:\-–=]",
    re.IGNORECASE,
)
ADV_Q_RE = re.compile(r"^\s*Q\.?\s*(\d{1,2})\s*[\.\):]", re.IGNORECASE)
SUBJ_HEADER_RE = re.compile(
    r"\b(Mathematics|Physics|Chemistry)\s*(?:Section\s*[AB]|Part)?\b",
    re.IGNORECASE,
)
OPTION_ID_RE = re.compile(r"\b(\d{9,12})\b")


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "LockkIn-PDF-Converter/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        return resp.read()


def fetch_json(url: str) -> Any:
    return json.loads(fetch_bytes(url).decode("utf-8"))


def trim_whitespace(img: Image.Image, pad: int = 16) -> Image.Image:
    rgb = img.convert("RGB")
    bg = Image.new("RGB", rgb.size, (255, 255, 255))
    diff = ImageChops.difference(rgb, bg)
    bbox = diff.getbbox()
    if not bbox:
        return rgb
    left = max(0, bbox[0] - pad)
    top = max(0, bbox[1] - pad)
    right = min(rgb.width, bbox[2] + pad)
    bottom = min(rgb.height, bbox[3] + pad)
    return rgb.crop((left, top, right, bottom))


def save_webp(img: Image.Image, out_path: Path, quality: int = 82) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=quality, method=4)
    raw = buf.getvalue()
    out_path.write_bytes(raw)
    return len(raw)


def normalize_r2_id_from_slug(slug: str) -> Optional[Tuple[str, str, int, str, str]]:
    """
    Maps Worker slugs to LockkIn R2 IDs:
      jee-main-2026-apr-05-s1  -> ("main/2026/05-apr-s1", "JEE Main", 2026, "05 Apr", "Shift 1")
      jee-main-2025-jan-23-s2  -> ("main/2025/23-jan-s2", "JEE Main", 2025, "23 Jan", "Shift 2")
      jee-adv-2025-p1          -> ("advanced/2025/paper1", "JEE Advanced", 2025, "May 2025", "Paper 1")
    """
    s = slug.strip().lower()
    m_main = re.match(
        r"^jee-main-(201\d|202[0-6])-(?:s[12]-)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)-(\d{1,2})-s([12])$",
        s,
    )
    if m_main:
        year = int(m_main.group(1))
        mon = m_main.group(2)
        day = m_main.group(3).zfill(2)
        shift_num = m_main.group(4)
        paper_id = f"main/{year}/{day}-{mon}-s{shift_num}"
        return (paper_id, "JEE Main", year, f"{day} {MONTH_MAP[mon]}", f"Shift {shift_num}")

    m_adv = re.match(r"^jee-adv(?:anced)?-(201\d|202[0-6])-p([12])$", s)
    if m_adv:
        year = int(m_adv.group(1))
        paper_num = m_adv.group(2)
        paper_id = f"advanced/{year}/paper{paper_num}"
        return (paper_id, "JEE Advanced", year, f"May {year}", f"Paper {paper_num}")

    return None


def parse_session_key_pdf(pdf_bytes: bytes) -> Dict[str, str]:
    """
    Best-effort extractor for NTA session answer-key PDFs (Question ID -> Option ID or value).
    Returns {} cleanly if PDF is scanned/image-only or uses non-standard layout.
    """
    mapping: Dict[str, str] = {}
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception:
        return mapping

    for page in doc:
        text = page.get_text("text") or ""
        # Common NTA table lines contain `<10-11 digit QuestionID> <10-11 digit OptionID|number|Drop>`
        for line in text.splitlines():
            clean = line.strip()
            m = re.match(r"^(\d{9,12})\s+(\d{9,12}|-?\d+(?:\.\d+)?|Drop(?:ped)?)$", clean, re.IGNORECASE)
            if m:
                mapping[m.group(1)] = m.group(2)
    doc.close()
    return mapping


def detect_subject_for_question(q_index: int, total_found: int, explicit_subject: Optional[str]) -> str:
    if explicit_subject in ("Physics", "Chemistry", "Mathematics"):
        return explicit_subject
    if total_found == 90:
        if q_index <= 30:
            return "Mathematics"
        if q_index <= 60:
            return "Physics"
        return "Chemistry"
    if total_found == 75:
        if q_index <= 25:
            return "Mathematics"
        if q_index <= 50:
            return "Physics"
        return "Chemistry"
    third = max(1, round(total_found / 3))
    if q_index <= third:
        return "Physics"
    if q_index <= third * 2:
        return "Chemistry"
    return "Mathematics"


def stitch_vertical(images: List[Image.Image]) -> Image.Image:
    if len(images) == 1:
        return images[0]
    width = max(im.width for im in images)
    total_h = sum(im.height for im in images)
    canvas = Image.new("RGB", (width, total_h), (255, 255, 255))
    y = 0
    for im in images:
        canvas.paste(im, (0, y))
        y += im.height
    return canvas


def extract_tcs_ion_questions(
    doc: fitz.Document,
    dpi: int,
    answer_key_map: Dict[str, str],
) -> List[Dict[str, Any]]:
    """
    Detects TCS iON question boundaries using `Question Number : X Question Id : Y`
    blocks across pages, skips the noisy TCS iON metadata header lines, and renders
    clean cropped WebP images containing the question + options (exact `02 Apr 2026` style).
    """
    markers: List[Dict[str, Any]] = []
    current_subject: Optional[str] = None

    for p_idx in range(len(doc)):
        page = doc[p_idx]
        blocks = page.get_text("blocks")
        blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))

        for b in blocks:
            text = (b[4] or "").strip()
            if not text:
                continue

            sm = SUBJ_HEADER_RE.search(text)
            if sm and len(text) < 60:
                word = sm.group(1).lower()
                if word.startswith("math"):
                    current_subject = "Mathematics"
                elif word.startswith("phys"):
                    current_subject = "Physics"
                elif word.startswith("chem"):
                    current_subject = "Chemistry"

            qm = Q_HEADER_RE.search(text)
            if qm:
                q_num = int(qm.group(1))
                q_id = qm.group(2)
                tm = Q_TYPE_RE.search(text)
                raw_type = (tm.group(1) if tm else "MCQ").upper()
                q_type = "num" if raw_type in ("SA", "NAT", "NUM", "NUMERIC") else "mcq"
                # Crop starts right below the TCS iON metadata strip if present in the same block
                crop_y0 = b[3] + 2 if TCS_META_TAIL_RE.search(text) else b[1]
                markers.append(
                    {
                        "q_num": q_num,
                        "q_id": q_id,
                        "type": q_type,
                        "subject": current_subject,
                        "page": p_idx,
                        "header_y0": b[1],
                        "crop_y0": crop_y0,
                    }
                )

    if not markers:
        return []

    zoom = dpi / 72.0
    matrix = fitz.Matrix(zoom, zoom)
    results: List[Dict[str, Any]] = []

    for i, m in enumerate(markers):
        start_page = m["page"]
        start_y = m["crop_y0"]
        if i + 1 < len(markers):
            end_page = markers[i + 1]["page"]
            end_y = markers[i + 1]["header_y0"] - 4
        else:
            end_page = min(len(doc) - 1, start_page + 1)
            end_y = doc[end_page].rect.height - 24

        slices: List[Image.Image] = []
        raw_text_parts: List[str] = []

        for p_idx in range(start_page, end_page + 1):
            page = doc[p_idx]
            rect = page.rect
            y0 = max(rect.y0, start_y if p_idx == start_page else rect.y0 + 30)
            y1 = min(rect.y1 - 22, end_y if p_idx == end_page else rect.y1 - 22)
            if y1 <= y0 + 8:
                continue
            # Stop crop above any printed "Correct Answer:" / "Answer Key:" footer line
            for blk in page.get_text("blocks"):
                by0, by1 = blk[1], blk[3]
                if by0 >= y0 + 24 and by0 < y1:
                    btxt = (blk[4] or "").strip()
                    if any(ANSWER_BANNER_RE.match(ln) for ln in btxt.splitlines()):
                        y1 = min(y1, by0 - 4)
            if y1 <= y0 + 8:
                continue
            clip = fitz.Rect(rect.x0 + 18, y0, rect.x1 - 18, y1)
            raw_text_parts.append(page.get_text("text", clip=clip) or "")
            pix = page.get_pixmap(matrix=matrix, clip=clip, alpha=False)
            im = Image.open(io.BytesIO(pix.tobytes("png")))
            slices.append(im)

        if not slices:
            continue

        merged = trim_whitespace(stitch_vertical(slices), pad=14)
        # Skip tiny blank fragments
        if merged.height < 40 or merged.width < 100:
            continue

        # Attempt to map NTA option ID -> A/B/C/D if answer_key_map matched
        ans_val = ""
        raw_ans = answer_key_map.get(m["q_id"])
        if raw_ans:
            if raw_ans.lower().startswith("drop"):
                ans_val = ""
            elif m["type"] == "num":
                ans_val = raw_ans
            else:
                opt_ids = OPTION_ID_RE.findall("\n".join(raw_text_parts))
                # Keep unique ordered option IDs after the question ID
                seen_opts: List[str] = []
                for oid in opt_ids:
                    if oid != m["q_id"] and oid not in seen_opts:
                        seen_opts.append(oid)
                if raw_ans in seen_opts[:4]:
                    ans_val = ["A", "B", "C", "D"][seen_opts[:4].index(raw_ans)]

        results.append(
            {
                "n": m["q_num"],
                "questionId": m["q_id"],
                "subject": m["subject"],
                "type": m["type"],
                "section": "Section B" if m["type"] == "num" else "Section A",
                "ans": ans_val,
                "isDropped": bool(raw_ans and raw_ans.lower().startswith("drop")),
                "image": merged,
            }
        )

    return results


def convert_single_pdf(
    pdf_bytes: bytes,
    paper_id: str,
    exam_label: str,
    year: int,
    date_label: str,
    shift_label: str,
    out_root: Path,
    dpi: int,
    quality: int,
    answer_key_map: Dict[str, str],
    free: bool = False,
) -> Dict[str, Any]:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    total_pages = len(doc)
    questions = extract_tcs_ion_questions(doc, dpi=dpi, answer_key_map=answer_key_map)
    doc.close()

    if not questions:
        return {
            "id": paper_id,
            "status": "no_text_markers",
            "pages": total_pages,
            "reason": (
                "PDF has scanned/image-only pages with no selectable 'Question Number :' text layer. "
                "Use OCR (e.g. ocrmypdf --skip-text) or a vision cropper first before running this script."
            ),
        }

    paper_dir = out_root / paper_id
    img_dir = paper_dir / "image"
    img_dir.mkdir(parents=True, exist_ok=True)

    by_subject: Dict[str, List[Dict[str, Any]]] = {
        "Physics": [],
        "Chemistry": [],
        "Mathematics": [],
    }

    total_bytes = 0
    answered_count = 0
    for idx, q in enumerate(questions, start=1):
        subj = detect_subject_for_question(idx, len(questions), q["subject"])
        img_name = f"q{idx}.webp"
        img_bytes = save_webp(q["image"], img_dir / img_name, quality=quality)
        total_bytes += img_bytes
        if q["ans"] or q["isDropped"]:
            answered_count += 1

        entry: Dict[str, Any] = {
            "n": q["n"] if q["n"] > 0 else idx,
            "section": q["section"],
            "type": q["type"],
            "img": f"image/{img_name}",
            "ans": q["ans"],
        }
        if q["isDropped"]:
            entry["isDropped"] = True
        by_subject[subj].append(entry)

    file_map = {
        "Physics": "phy.json",
        "Chemistry": "chem.json",
        "Mathematics": "math.json",
    }
    for subj, fname in file_map.items():
        (paper_dir / fname).write_text(
            json.dumps({"subject": subj, "questions": by_subject[subj]}, indent=2),
            encoding="utf-8",
        )

    is_adv = exam_label == "JEE Advanced"
    meta = {
        "exam": exam_label,
        "year": year,
        "date": date_label,
        "shift": shift_label,
        "totalPrinted": len(questions),
        "toAttempt": len(questions),
        "marking": {
            "mcq": "+4/-1" if not is_adv else "+3/-1",
            "num": "+4/-1" if year >= 2025 else "+4/0",
            **({"multi": "+4/-2"} if is_adv else {}),
        },
        "sections": ["Section A (MCQ)", "Section B (Numerical)"],
        "questionCount": len(questions),
        "free": free,
        "keyStatus": "verified" if answered_count == len(questions) else "missing",
        "title": f"{exam_label} {year} ({date_label} · {shift_label})",
    }
    (paper_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    return {
        "id": paper_id,
        "status": "ok",
        "pages": total_pages,
        "questions": len(questions),
        "answered": answered_count,
        "counts": {k: len(v) for k, v in by_subject.items()},
        "images_mb": round(total_bytes / (1024 * 1024), 2),
        "out_dir": str(paper_dir),
    }


def upload_folder_to_r2(paper_dir: Path, paper_id: str, bucket: str) -> None:
    files: List[Tuple[Path, str]] = []
    for jf in ("meta.json", "phy.json", "chem.json", "math.json"):
        p = paper_dir / jf
        if p.exists():
            files.append((p, "application/json"))
    img_dir = paper_dir / "image"
    if img_dir.exists():
        for wp in sorted(img_dir.glob("*.webp")):
            files.append((wp, "image/webp"))

    for file_path, ct in files:
        rel = file_path.relative_to(paper_dir).as_posix()
        key = f"{bucket}/{paper_id}/{rel}"
        cmd = [
            "npx",
            "wrangler",
            "r2",
            "object",
            "put",
            key,
            "--file",
            str(file_path),
            "--content-type",
            ct,
            "--remote",
        ]
        print(f"Uploading {key} ...")
        subprocess.run(cmd, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert R2 PDFs to LockkIn CBT format.")
    parser.add_argument("--worker", default=DEFAULT_WORKER_URL, help="Cloudflare Worker base URL")
    parser.add_argument("--bucket", default=DEFAULT_BUCKET, help="R2 bucket name for --upload")
    parser.add_argument("--out", default="./r2-cbt-output", help="Output root directory")
    parser.add_argument("--slug", help="Single Worker slug (e.g. jee-main-2026-apr-05-s1)")
    parser.add_argument("--pdf", help="Local PDF path instead of downloading from Worker")
    parser.add_argument("--key-pdf", help="Optional local session answer-key PDF path")
    parser.add_argument("--id", dest="paper_id", help="R2 paper ID for --pdf (e.g. main/2026/05-apr-s1)")
    parser.add_argument("--date", help='Display date for --pdf (e.g. "05 Apr")')
    parser.add_argument("--shift", help='Display shift for --pdf (e.g. "Shift 1")')
    parser.add_argument("--exam", choices=["main", "adv", "all"], default="main")
    parser.add_argument("--all", action="store_true", help="Batch convert all matching Worker papers")
    parser.add_argument("--dpi", type=int, default=160, help="Render DPI for WebP crops (default: 160)")
    parser.add_argument("--quality", type=int, default=82, help="WebP quality 1-100 (default: 82)")
    parser.add_argument("--upload", action="store_true", help="Upload converted folder(s) to R2 via wrangler")
    args = parser.parse_args()

    out_root = Path(args.out).resolve()
    out_root.mkdir(parents=True, exist_ok=True)
    worker = args.worker.rstrip("/")

    # Mode 1: Local PDF
    if args.pdf:
        if not args.paper_id:
            print("--id is required when using --pdf (e.g. --id main/2026/05-apr-s1)", file=sys.stderr)
            sys.exit(1)
        parts = args.paper_id.split("/")
        is_adv = parts[0] == "advanced"
        exam_label = "JEE Advanced" if is_adv else "JEE Main"
        year = int(parts[1])
        date_label = args.date or (f"May {year}" if is_adv else parts[2])
        shift_label = args.shift or ("Paper 1" if is_adv else "Shift 1")
        key_map = parse_session_key_pdf(Path(args.key_pdf).read_bytes()) if args.key_pdf else {}
        res = convert_single_pdf(
            pdf_bytes=Path(args.pdf).read_bytes(),
            paper_id=args.paper_id,
            exam_label=exam_label,
            year=year,
            date_label=date_label,
            shift_label=shift_label,
            out_root=out_root,
            dpi=args.dpi,
            quality=args.quality,
            answer_key_map=key_map,
        )
        print(json.dumps(res, indent=2))
        if args.upload and res["status"] == "ok":
            upload_folder_to_r2(Path(res["out_dir"]), args.paper_id, args.bucket)
        return

    # Mode 2: Worker manifest (single --slug or --all)
    index = fetch_json(f"{worker}/papers/index.json")
    papers = index.get("papers", [])
    if args.slug:
        targets = [p for p in papers if p.get("id") == args.slug]
        if not targets:
            print(f"Slug not found in Worker index: {args.slug}", file=sys.stderr)
            sys.exit(1)
    elif args.all:
        targets = [
            p
            for p in papers
            if args.exam == "all" or p.get("exam") == args.exam
        ]
    else:
        parser.print_help()
        return

    summary: List[Dict[str, Any]] = []
    for p in targets:
        slug = p.get("id", "")
        meta_key = p.get("metaKey") or f"papers/{slug}/meta.json"
        mapped = normalize_r2_id_from_slug(slug)
        if not mapped:
            summary.append({"slug": slug, "status": "skipped_unrecognized_slug"})
            continue
        paper_id, exam_label, year, date_label, shift_label = mapped
        meta = fetch_json(f"{worker}/{meta_key}")
        source_pdf = meta.get("sourcePdf")
        if not source_pdf:
            summary.append({"slug": slug, "id": paper_id, "status": "no_source_pdf"})
            continue

        print(f"\n==> Converting {slug} -> {paper_id} ({source_pdf})")
        pdf_bytes = fetch_bytes(f"{worker}/{source_pdf}")
        key_map: Dict[str, str] = {}
        for sk in meta.get("matchedSessionKeys") or []:
            try:
                key_map.update(parse_session_key_pdf(fetch_bytes(f"{worker}/{sk}")))
            except Exception:
                pass

        res = convert_single_pdf(
            pdf_bytes=pdf_bytes,
            paper_id=paper_id,
            exam_label=exam_label,
            year=year,
            date_label=date_label,
            shift_label=shift_label,
            out_root=out_root,
            dpi=args.dpi,
            quality=args.quality,
            answer_key_map=key_map,
        )
        print(json.dumps(res, indent=2))
        summary.append(res)
        if args.upload and res["status"] == "ok":
            upload_folder_to_r2(Path(res["out_dir"]), paper_id, args.bucket)

    summary_path = out_root / "conversion-summary.json"
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    ok_count = sum(1 for r in summary if r.get("status") == "ok")
    print(f"\nDone: {ok_count}/{len(summary)} converted. Summary saved to {summary_path}")


if __name__ == "__main__":
    main()

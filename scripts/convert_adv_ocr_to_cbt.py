import argparse, base64, json, re, sys
from pathlib import Path
import fitz

SUBJ_MAP = {
    "CHEMISTRY": ("chem.json", "Chemistry"),
    "PHYSICS": ("phy.json", "Physics"),
    "MATHEMATICS": ("math.json", "Mathematics"),
}
ANS_RE = re.compile(
    r"^\s*(?:ANSWER(?:\s+Q\d+)?\s*(?::|-)?\s*|ANS(?:\s+FOR\s+Q\.?\s*\d+)?\.?\s*(?::|-)?\s*)"
    r"\(?\[?([A-D0-9.,\s]+?\s*(?:TO\s*[A-D0-9.]+)?|\s*)\]?\)?\s*$",
    re.I,
)
Q_HEAD_RE = re.compile(r"^\s*Q\.?\s*(\d{1,3})\b", re.I)
KEY_PAIR_RE = re.compile(r"\bQ\.?\s*(\d{1,3})\s*[:\-\)]?\s*\(?([A-D0-9]+(?:\s*,\s*[A-D0-9]+)*)\)?", re.I)

def clean_ans(raw: str) -> str:
    ans = re.sub(r"[\[\]\s]+", "", (raw or "").upper())
    rng = re.fullmatch(r"([0-9.]+)TO([0-9.]+)", ans)
    if rng:
        try:
            ans = f"{(float(rng.group(1)) + float(rng.group(2))) / 2:.4f}".rstrip("0").rstrip(".")
        except ValueError:
            return ""
    if ans in ("", ".", "NA", "N/A", "NONE"):
        return ""
    if re.fullmatch(r"[A-D](?:,[A-D])*", ans):
        return ans
    if ans.isalpha() and set(ans) <= set("ABCD"):
        return ",".join(sorted(set(ans)))
    if re.fullmatch(r"-?\d+(?:\.\d+)?", ans):
        return ans
    return ""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", required=True); ap.add_argument("--id", required=True)
    ap.add_argument("--out", required=True); ap.add_argument("--year", type=int, default=2011)
    ap.add_argument("--shift", default="Paper 1"); ap.add_argument("--dpi", type=int, default=140)
    args = ap.parse_args()
    doc = fitz.open(args.pdf)
    zoom = args.dpi / 72.0

    # Pass 1: collect answer-key map from key pages/lines
    ans_map = {}
    page_texts = []
    for page in doc:
        txt = page.get_text("text")
        lines = txt.splitlines()
        page_texts.append((txt, lines))
        u_txt = txt.upper()
        if "ANSWER KEY" in u_txt or "ANSWERS FOR THE ABOVE" in u_txt or "KEY" in u_txt:
            for m in KEY_PAIR_RE.finditer(txt):
                qno = int(m.group(1))
                val = clean_ans(m.group(2))
                if val and qno not in ans_map:
                    ans_map[qno] = val

    # Pass 2: extract question pages
    buckets = {"chem.json": [], "phy.json": [], "math.json": []}
    cur_file, q_num = "chem.json", 0
    candidates = []

    for pno, (txt, lines) in enumerate(page_texts):
        u_txt = txt.upper()
        for l in lines:
            u = l.upper()
            for k, (fn, _) in SUBJ_MAP.items():
                if k in u and ("PART" in u or len(l.strip()) <= 15):
                    cur_file = fn

        inline_ans = ""
        for l in lines:
            m = ANS_RE.match(l)
            if m:
                inline_ans = clean_ans(m.group(1) or "")
                if inline_ans:
                    break

        q_match = None
        for l in lines[:12]:
            qm = Q_HEAD_RE.match(l)
            if qm:
                q_match = int(qm.group(1))
                break

        is_key_page = ("ANSWER KEYS" in u_txt and len(txt) < 1200)
        has_question_signals = (
            bool(inline_ans)
            or (q_match is not None and not is_key_page)
            or any(k in u_txt for k in ("(A)", "(B)", "(C)", "(D)", "MARKING SCHEME", "INTEGER", "NUMERICAL"))
        )
        if is_key_page or not has_question_signals:
            continue

        ans = inline_ans or (ans_map.get(q_match, "") if q_match is not None else "")
        candidates.append((pno, cur_file, q_match, ans))

    for pno, subj_file, q_match, ans in candidates:
        q_num += 1
        page = doc[pno]
        png = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom)).tobytes("png")
        q_type = "num" if re.fullmatch(r"-?\d+(?:\.\d+)?", ans) else ("multi" if "," in ans else "mcq")
        item = {
            "n": q_num,
            "section": "A",
            "type": q_type,
            "chapter": "General",
            "img": "data:image/png;base64," + base64.b64encode(png).decode(),
        }
        if ans:
            item["ans"] = ans
        buckets[subj_file].append(item)

    out_dir = Path(args.out) / args.id
    out_dir.mkdir(parents=True, exist_ok=True)
    total = 0
    if sum(len(v) for v in buckets.values()) > 0 and sum(1 for v in buckets.values() if v) == 1:
        all_qs = [q for v in buckets.values() for q in v]
        n = len(all_qs)
        s1, s2 = n // 3, (2 * n) // 3
        buckets = {"math.json": all_qs[:s1], "phy.json": all_qs[s1:s2], "chem.json": all_qs[s2:]}

    for fn, subj in [("chem.json", "Chemistry"), ("phy.json", "Physics"), ("math.json", "Mathematics")]:
        qs = buckets[fn]
        total += len(qs)
        (out_dir / fn).write_text(json.dumps({"subject": subj, "questions": qs}))

    (out_dir / "meta.json").write_text(json.dumps({
        "exam": "JEE Advanced", "year": args.year, "date": str(args.year),
        "shift": args.shift, "totalPrinted": total, "toAttempt": total,
        "marking": {"mcq": "+3/-1", "num": "+4/0", "multi": "+4/-2"},
        "sections": ["Section A"], "questionCount": total, "free": False,
        "title": f"JEE Advanced {args.year} ({args.shift})"
    }, indent=2))
    print(json.dumps({"id": args.id, "questions": total, "out": str(out_dir)}))

if __name__ == "__main__":
    main()

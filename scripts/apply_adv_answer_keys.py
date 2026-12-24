#!/usr/bin/env python3
"""
Apply staged JEE Advanced answer keys to a backup snapshot of `adv_index.json`
without ever modifying the backup file or touching Cloudflare R2.

Workflow:
  1. Reads base index snapshot (default: backups/adv_index/adv_index.2026-12-24.json)
  2. Reads staged keys (default: staging/adv_answer_keys.json)
  3. Merges non-empty `ans` values matched by `(paper, r2_key)` into a deep copy
  4. Recalculates `with_ans` strictly from non-empty `ans` counts
  5. Writes staged output (default: staging/adv_index.next.json) unless --dry-run
  6. Prints summary & optional item-level diff (e.g. --diff-paper 2025_1)
  7. Runs read-only validator: node scripts/validate-adv-index.mjs <out>

Examples:
  python3 scripts/apply_adv_answer_keys.py
  python3 scripts/apply_adv_answer_keys.py --dry-run --diff-paper 2025_1
  python3 scripts/apply_adv_answer_keys.py --base /path/to/backup.json --diff-paper 2025_1
"""

from __future__ import annotations

import argparse
import copy
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

DEFAULT_BASE = Path("backups/adv_index/adv_index.2026-12-24.json")
DEFAULT_KEYS = Path("staging/adv_answer_keys.json")
DEFAULT_OUT = Path("staging/adv_index.next.json")
VALIDATOR_SCRIPT = Path("scripts/validate-adv-index.mjs")

SINGLE_ANS_RE = re.compile(r"^[A-D]$", re.IGNORECASE)
MULTI_ANS_RE = re.compile(r"^[A-D](?:\s*,\s*[A-D])+$", re.IGNORECASE)
NUM_EXACT_RE = re.compile(r"^\[\s*(-?\d+(?:\.\d+)?)\s*\]$")
NUM_RANGE_RE = re.compile(r"^\[\s*(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)\s*\]$", re.IGNORECASE)
DROP_ANS_RE = re.compile(r"^DROP$", re.IGNORECASE)


def validate_ans_format(raw: str) -> Tuple[bool, str]:
    val = raw.strip()
    if not val:
        return True, "empty"
    if DROP_ANS_RE.match(val):
        return True, "drop"
    if SINGLE_ANS_RE.match(val):
        return True, "mcq_single"
    if MULTI_ANS_RE.match(val):
        parts = [p.strip().upper() for p in val.split(",")]
        if len(set(parts)) != len(parts):
            return False, "duplicate letters in comma-separated multi-correct answer"
        return True, "mcq_multi"
    m_exact = NUM_EXACT_RE.match(val)
    if m_exact:
        return True, "num_exact"
    m_range = NUM_RANGE_RE.match(val)
    if m_range:
        lo, hi = float(m_range.group(1)), float(m_range.group(2))
        if lo > hi:
            return False, f"range min ({lo}) > max ({hi})"
        return True, "num_range"
    return (
        False,
        "does not match A-D, comma-separated multi-correct, [num], [min to max], or DROP",
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Safely apply staged JEE Advanced answer keys to a backup adv_index.json snapshot."
    )
    parser.add_argument("--base", type=Path, default=DEFAULT_BASE, help="Base snapshot JSON path (read-only).")
    parser.add_argument("--keys", type=Path, default=DEFAULT_KEYS, help="Staging answer keys JSON path (read-only).")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="Staged output JSON path.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Do not write --out; only compute and display the diff.",
    )
    parser.add_argument(
        "--diff-paper",
        type=str,
        default=None,
        help="Show item-level diff for a specific paper ID (e.g. 2025_1).",
    )
    parser.add_argument(
        "--overwrite-existing",
        action="store_true",
        help="Allow staging keys to overwrite already non-empty ans values in base.",
    )
    parser.add_argument(
        "--skip-validate",
        action="store_true",
        help="Skip invoking scripts/validate-adv-index.mjs on the output file.",
    )
    return parser.parse_args()


def load_json(path: Path, label: str) -> Any:
    if not path.exists():
        print(f"Error: {label} file not found: {path}", file=sys.stderr)
        sys.exit(2)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"Error: Invalid JSON in {label} ({path}): {exc}", file=sys.stderr)
        sys.exit(2)


def safety_check_paths(base: Path, out: Path) -> None:
    if base.resolve() == out.resolve():
        print("Error: --out must never equal --base (backup must remain immutable).", file=sys.stderr)
        sys.exit(2)
    if "backups" in out.parts:
        print("Error: Refusing to write staged output inside backups/ directory.", file=sys.stderr)
        sys.exit(2)


def main() -> int:
    args = parse_args()
    safety_check_paths(args.base, args.out)

    base_data = load_json(args.base, "base snapshot")
    keys_data = load_json(args.keys, "staging keys")

    if not isinstance(base_data, list):
        print("Error: Expected base snapshot top-level JSON to be a list of papers.", file=sys.stderr)
        return 2
    staged_papers = keys_data.get("papers") if isinstance(keys_data, dict) else None
    if not isinstance(staged_papers, dict):
        print("Error: Expected staging keys JSON to contain a 'papers' object.", file=sys.stderr)
        return 2

    next_data = copy.deepcopy(base_data)

    total_updated = 0
    total_skipped_existing = 0
    total_invalid = 0
    unknown_keys: List[str] = []
    invalid_entries: List[str] = []
    paper_summaries: List[Dict[str, Any]] = []
    diff_rows_by_paper: Dict[str, List[Dict[str, Any]]] = {}

    for paper_obj in next_data:
        pid = str(paper_obj.get("paper", "")).strip()
        items = paper_obj.get("items")
        if not isinstance(items, list):
            continue

        old_with_ans = paper_obj.get("with_ans", 0)
        staged_entry = staged_papers.get(pid)
        staged_items = staged_entry.get("items", {}) if isinstance(staged_entry, dict) else {}

        base_r2_keys = {str(it.get("r2_key", "")).strip() for it in items}
        for k in staged_items.keys():
            if k not in base_r2_keys:
                unknown_keys.append(f"{pid}: {k}")

        updated_count = 0
        skipped_existing = 0
        paper_diffs: List[Dict[str, Any]] = []

        for it in items:
            r2_key = str(it.get("r2_key", "")).strip()
            old_ans = str(it.get("ans", "") or "").strip()
            staged_item = staged_items.get(r2_key)
            new_ans = (
                str(staged_item.get("ans", "") or "").strip()
                if isinstance(staged_item, dict)
                else ""
            )

            final_ans = old_ans
            status = "unchanged"

            if new_ans:
                ok, reason = validate_ans_format(new_ans)
                if not ok:
                    total_invalid += 1
                    invalid_entries.append(
                        f"{pid} {r2_key} (b={it.get('block')}, q={it.get('q')}): {new_ans!r} -> {reason}"
                    )
                    status = "invalid"
                elif old_ans and not args.overwrite_existing:
                    skipped_existing += 1
                    total_skipped_existing += 1
                    status = "skipped_existing"
                elif new_ans != old_ans:
                    it["ans"] = new_ans
                    final_ans = new_ans
                    updated_count += 1
                    total_updated += 1
                    status = "updated"
                else:
                    status = "same"

            if args.diff_paper and pid == args.diff_paper:
                paper_diffs.append(
                    {
                        "block": it.get("block"),
                        "q": it.get("q"),
                        "subject": it.get("subject"),
                        "actual_subject": (
                            staged_item.get("actual_subject")
                            if isinstance(staged_item, dict)
                            else it.get("subject")
                        ),
                        "r2_key": r2_key,
                        "old_ans": old_ans,
                        "new_ans": final_ans,
                        "status": status,
                        "note": (
                            staged_item.get("note", "")
                            if isinstance(staged_item, dict)
                            else ""
                        ),
                    }
                )

        # Recalculate with_ans strictly from actual non-empty ans count
        new_with_ans = sum(1 for it in items if str(it.get("ans", "") or "").strip())
        paper_obj["with_ans"] = new_with_ans

        if pid in staged_papers or updated_count > 0 or old_with_ans != new_with_ans:
            paper_summaries.append(
                {
                    "paper": pid,
                    "mode": paper_obj.get("mode", ""),
                    "count": len(items),
                    "old_with_ans": old_with_ans,
                    "new_with_ans": new_with_ans,
                    "updated": updated_count,
                    "skipped_existing": skipped_existing,
                }
            )

        if args.diff_paper and pid == args.diff_paper:
            diff_rows_by_paper[pid] = paper_diffs

    print(
        f"Mode: {'DRY RUN (no output written)' if args.dry_run else f'STAGED WRITE -> {args.out}'}"
    )
    print(f"Base snapshot (read-only): {args.base}")
    print(f"Staging keys  (read-only): {args.keys}")
    print("")
    print("paper   | mode    | count | old_with_ans | new_with_ans | updated | skipped")
    print("-" * 77)
    for row in paper_summaries:
        print(
            f"{row['paper']:<7} | {row['mode']:<7} | {row['count']:>5} | "
            f"{row['old_with_ans']:>12} | {row['new_with_ans']:>12} | "
            f"{row['updated']:>7} | {row['skipped_existing']:>7}"
        )

    print(
        f"\nTotals: updated={total_updated}, skipped_existing={total_skipped_existing}, "
        f"invalid={total_invalid}, unknown_r2_keys={len(unknown_keys)}"
    )

    if unknown_keys:
        print("\nUnknown r2_key entries in staging keys (ignored):")
        for u in unknown_keys[:20]:
            print(f"  - {u}")
    if invalid_entries:
        print("\nInvalid staged ans entries (NOT applied):")
        for inv in invalid_entries[:20]:
            print(f"  - {inv}")

    if args.diff_paper:
        rows = diff_rows_by_paper.get(args.diff_paper)
        print(f"\n=== DRY-RUN DIFF FOR {args.diff_paper} ===")
        if rows is None:
            print(f"Paper '{args.diff_paper}' not found in base snapshot.")
        else:
            changed = sum(1 for r in rows if r["status"] == "updated")
            pending = sum(1 for r in rows if not r["new_ans"])
            print(
                f"Items: {len(rows)} | changed: {changed} | still_empty: {pending} | "
                f"with_ans: {sum(1 for r in rows if r['old_ans'])} -> {sum(1 for r in rows if r['new_ans'])}"
            )
            print("blk |  q | tag  | real | r2_key                   | old -> new | status")
            print("-" * 82)
            for r in rows:
                old_disp = r["old_ans"] if r["old_ans"] else '""'
                new_disp = r["new_ans"] if r["new_ans"] else '""'
                note_suffix = f"  # {r['note']}" if r["note"] else ""
                print(
                    f"{str(r['block']):>3} | {str(r['q']):>2} | "
                    f"{str(r['subject']):<4} | {str(r['actual_subject']):<4} | "
                    f"{r['r2_key']:<24} | {old_disp:<3} -> {new_disp:<3} | "
                    f"{r['status']}{note_suffix}"
                )

    if total_invalid > 0:
        print("\nAborting write due to invalid answer format(s).", file=sys.stderr)
        return 1

    if args.dry_run:
        return 0

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(next_data, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"\nWrote staged index: {args.out} (backup and live R2 untouched).")

    if not args.skip_validate and VALIDATOR_SCRIPT.exists():
        print(f"\nRunning validator: node {VALIDATOR_SCRIPT} {args.out}")
        proc = subprocess.run(
            ["node", str(VALIDATOR_SCRIPT), str(args.out)],
            check=False,
        )
        return proc.returncode

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

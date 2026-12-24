import csv, json, sys

BOOKLET_2022_2025 = {"0": "math", "1": "phy", "2": "chem"}

def resolve_subject(paper_meta, item_meta):
    note = paper_meta.get("subject_order_note", "")
    blk = str(item_meta.get("block", ""))
    if "2022–2025" in note or "2022-2025" in note:
        if blk in BOOKLET_2022_2025:
            return BOOKLET_2022_2025[blk]
    return (item_meta.get("actual_subject") or item_meta.get("subject") or "").strip().lower()

def main():
    if len(sys.argv) != 3:
        print("Usage: python3 scripts/import_keys_from_map.py <paper_id> <map_csv:subject,q,ans>")
        sys.exit(1)
    paper, map_csv = sys.argv[1], sys.argv[2]
    keys = json.load(open("staging/adv_answer_keys.json"))
    paper_meta = keys["papers"][paper]
    items = paper_meta["items"]

    lookup = {}
    with open(map_csv) as f:
        for row in csv.DictReader(f):
            subj = row["subject"].strip().lower()
            q = int(row["q"])
            ans = row["ans"].strip()
            lookup[(subj, q)] = ans

    matched = 0
    unmatched_items = []
    for r2_key, meta in items.items():
        subj = resolve_subject(paper_meta, meta)
        q = int(meta["q"])
        if (subj, q) in lookup:
            meta["ans"] = lookup[(subj, q)]
            matched += 1
        else:
            unmatched_items.append((r2_key, subj, q))

    json.dump(keys, open("staging/adv_answer_keys.json", "w"), indent=2)
    print(f"{paper}: matched={matched}/{len(items)} | unmatched_items={unmatched_items[:10]}")

if __name__ == "__main__":
    main()

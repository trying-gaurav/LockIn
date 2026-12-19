# Uploading JEE Papers to Cloudflare R2 (`lockin-papers`)

All exam papers live in a **private** Cloudflare R2 bucket named `lockin-papers`, bound to the Cloudflare Pages project as `PAPERS` (`env.PAPERS`).
Never put question JSONs or answer keys inside `/public`, Firestore, or the client JS bundle.

## Folder Structure

Each paper folder must contain exactly 4 JSON files:

```text
<exam>/<year>/<shift>/
  meta.json
  phy.json
  chem.json
  math.json
```

Allowed `<exam>/<year>/<shift>` ID pattern (enforced by `/api/paper`):
- `main/2025/22-jan-s1`
- `main/2024/27-jan-s2`
- `advanced/2024/paper1`
- `advanced/2024/paper2`

Rules:
- `<exam>`: `main` or `advanced`
- `<year>`: `2010` to `2026`
- `<shift>`: lowercase letters, digits, and hyphens only

## 1. Validate Before Uploading

Run the validator script against a paper folder:

```bash
node scripts/validate-paper.mjs r2-sample-paper/main/2025/22-jan-s1
```

Make sure it prints `PASS` before uploading.

## 2. Upload All 4 Files to R2

Replace `<ID>` with the paper ID (for example `main/2025/22-jan-s1`) and `<FOLDER>` with your local folder path:

```bash
ID="main/2025/22-jan-s1"
FOLDER="r2-sample-paper/main/2025/22-jan-s1"

npx wrangler r2 object put "lockin-papers/${ID}/meta.json" --file "${FOLDER}/meta.json" --content-type application/json --remote
npx wrangler r2 object put "lockin-papers/${ID}/phy.json"  --file "${FOLDER}/phy.json"  --content-type application/json --remote
npx wrangler r2 object put "lockin-papers/${ID}/chem.json" --file "${FOLDER}/chem.json" --content-type application/json --remote
npx wrangler r2 object put "lockin-papers/${ID}/math.json" --file "${FOLDER}/math.json" --content-type application/json --remote
```

## 3. Add the Title Entry to `/public/manifest.json`

Add **metadata only** (no questions, no images, no answers) to `public/manifest.json`:

```json
{
  "papers": [
    {
      "id": "main/2025/22-jan-s1",
      "exam": "JEE Main",
      "year": 2025,
      "date": "22 Jan",
      "shift": "Shift 1",
      "free": true,
      "available": true
    },
    {
      "id": "main/2025/22-jan-s2",
      "exam": "JEE Main",
      "year": 2025,
      "date": "22 Jan",
      "shift": "Shift 2",
      "free": false,
      "available": true
    }
  ]
}
```

Then commit and deploy Cloudflare Pages so the updated `/manifest.json` is served.

## 4. Cloudflare Pages Bindings

In Cloudflare Dashboard -> **Workers & Pages** -> **your project** -> **Settings** -> **Bindings**:
1. **R2 Bucket**: create private bucket `lockin-papers` (do **not** enable public access / r2.dev URL).
2. Add binding on the Pages project: Variable name `PAPERS`, Bucket `lockin-papers` (Production & Preview).
3. *(Optional)* **KV Namespace** for daily rate limit (40 paper downloads/day per user): add binding named `PAPER_RATE_LIMIT`. If omitted, rate limiting is skipped cleanly.
4. Set environment variable `FIREBASE_PROJECT_ID` (defaults to `lockin-8bafe` if not set).

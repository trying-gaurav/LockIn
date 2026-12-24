#!/usr/bin/env node
/**
 * Read-only validator for JEE Advanced R2 index snapshots (`adv_index.json`).
 *
 * - Strictly read-only: makes no network calls and writes no files.
 * - Does not touch R2 or any app files.
 *
 * Usage:
 *   node scripts/validate-adv-index.mjs
 *   node scripts/validate-adv-index.mjs path/to/adv_index.json
 *   node scripts/validate-adv-index.mjs --json
 *   node scripts/validate-adv-index.mjs path/to/adv_index.json --json
 */

import fs from "node:fs";
import path from "node:path";

const DEFAULT_INPUT_PATH = path.join(
  "backups",
  "adv_index",
  "adv_index.2026-12-24.json"
);

const VALID_MODES = new Set(["cropped", "full_page_scan"]);
const SINGLE_ANS_RE = /^[A-D]$/i;
const MULTI_ANS_RE = /^[A-D](?:\s*,\s*[A-D])+$/i;
const NUM_EXACT_RE = /^\[\s*(-?\d+(?:\.\d+)?)\s*\]$/;
const NUM_RANGE_RE = /^\[\s*(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)\s*\]$/i;
const DROP_ANS_RE = /^DROP$/i;

function parseArgs(argv) {
  let filePath = DEFAULT_INPUT_PATH;
  let jsonOutput = false;

  for (const arg of argv) {
    if (arg === "--json") {
      jsonOutput = true;
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        [
          "Usage: node scripts/validate-adv-index.mjs [input.json] [--json]",
          `Default input: ${DEFAULT_INPUT_PATH}`,
        ].join("\n")
      );
      process.exit(0);
    } else if (!arg.startsWith("-")) {
      filePath = arg;
    }
  }

  return { filePath, jsonOutput };
}

function classifyAnswerFormat(rawAns) {
  const val = String(rawAns ?? "").trim();
  if (!val) return { ok: true, kind: "empty" };

  if (DROP_ANS_RE.test(val)) {
    return { ok: true, kind: "drop" };
  }

  if (SINGLE_ANS_RE.test(val)) {
    return { ok: true, kind: "mcq_single" };
  }

  if (MULTI_ANS_RE.test(val)) {
    const letters = val
      .split(",")
      .map((s) => s.trim().toUpperCase());
    if (new Set(letters).size !== letters.length) {
      return {
        ok: false,
        kind: "invalid",
        reason: "duplicate letters in comma-separated multi-correct answer",
      };
    }
    return { ok: true, kind: "mcq_multi" };
  }

  const exactMatch = val.match(NUM_EXACT_RE);
  if (exactMatch) {
    const n = Number(exactMatch[1]);
    if (Number.isFinite(n)) {
      return { ok: true, kind: "num_exact" };
    }
    return { ok: false, kind: "invalid", reason: "non-finite number inside []" };
  }

  const rangeMatch = val.match(NUM_RANGE_RE);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { ok: false, kind: "invalid", reason: "non-finite range bound inside []" };
    }
    if (min > max) {
      return { ok: false, kind: "invalid", reason: `range min (${min}) > max (${max})` };
    }
    return { ok: true, kind: "num_range" };
  }

  return {
    ok: false,
    kind: "invalid",
    reason:
      "does not match A-D, comma-separated multi-correct, [num], [min to max], or DROP",
  };
}

function parsePaperYear(paperId) {
  const m = String(paperId ?? "").match(/^(\d{4})[_-]\d+$/);
  return m ? Number(m[1]) : 0;
}

function validateIndex(data) {
  const papers = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray(data.papers)
    ? data.papers
    : null;

  if (!papers) {
    throw new Error("Top-level JSON must be an array of papers (or { papers: [...] }).");
  }

  const globalR2KeyOwners = new Map();
  const duplicateR2Keys = [];
  const emptyR2Keys = [];
  const invalidAnswers = [];
  const paperReports = [];
  const seenPaperIds = new Map();
  const duplicatePaperIds = [];

  for (let pIdx = 0; pIdx < papers.length; pIdx++) {
    const entry = papers[pIdx];
    const paperId =
      entry && typeof entry.paper === "string" && entry.paper.trim()
        ? entry.paper.trim()
        : `<index:${pIdx}>`;

    if (seenPaperIds.has(paperId)) {
      duplicatePaperIds.push({ paperId, firstIndex: seenPaperIds.get(paperId), duplicateIndex: pIdx });
    } else {
      seenPaperIds.set(paperId, pIdx);
    }

    const mode = typeof entry?.mode === "string" ? entry.mode.trim() : "";
    const items = Array.isArray(entry?.items) ? entry.items : null;
    const itemsLen = items ? items.length : 0;
    const declaredCount = entry?.count;
    const declaredWithAns = entry?.with_ans;

    const errors = [];
    const warnings = [];
    const blockReports = [];

    if (!VALID_MODES.has(mode)) {
      errors.push(`Invalid or missing mode: ${JSON.stringify(entry?.mode)}`);
    }
    if (!items) {
      errors.push("Missing or non-array items field");
    }

    const countMatches =
      typeof declaredCount === "number" &&
      Number.isFinite(declaredCount) &&
      declaredCount === itemsLen;
    if (!countMatches) {
      errors.push(
        `count (${JSON.stringify(declaredCount)}) !== items.length (${itemsLen})`
      );
    }

    let nonEmptyAnsCount = 0;
    const ansKinds = {
      mcq_single: 0,
      mcq_multi: 0,
      num_exact: 0,
      num_range: 0,
      drop: 0,
      invalid: 0,
    };

    const safeItems = items ?? [];
    for (let i = 0; i < safeItems.length; i++) {
      const it = safeItems[i] ?? {};
      const r2Key = typeof it.r2_key === "string" ? it.r2_key.trim() : "";
      const loc = {
        paper: paperId,
        index: i,
        block: it.block ?? null,
        q: it.q ?? null,
        page: it.page ?? null,
      };

      // 2. Empty or duplicate r2_key
      if (!r2Key) {
        emptyR2Keys.push(loc);
        errors.push(`Empty/missing r2_key at items[${i}]`);
      } else if (globalR2KeyOwners.has(r2Key)) {
        const firstOwner = globalR2KeyOwners.get(r2Key);
        duplicateR2Keys.push({ r2_key: r2Key, first: firstOwner, duplicate: loc });
        errors.push(
          `Duplicate r2_key "${r2Key}" (also in ${firstOwner.paper}[${firstOwner.index}])`
        );
      } else {
        globalR2KeyOwners.set(r2Key, loc);
      }

      // 3. Answer format validation
      const rawAns = it.ans === undefined || it.ans === null ? "" : String(it.ans).trim();
      if (rawAns.length > 0) {
        nonEmptyAnsCount += 1;
        const result = classifyAnswerFormat(rawAns);
        if (result.ok) {
          ansKinds[result.kind] += 1;
        } else {
          ansKinds.invalid += 1;
          invalidAnswers.push({ ...loc, r2_key: r2Key, ans: rawAns, reason: result.reason });
          errors.push(`Invalid ans "${rawAns}" at items[${i}] (${result.reason})`);
        }
      }
    }

    const withAnsMatches =
      typeof declaredWithAns === "number" &&
      Number.isFinite(declaredWithAns) &&
      declaredWithAns === nonEmptyAnsCount;
    if (!withAnsMatches) {
      errors.push(
        `with_ans (${JSON.stringify(declaredWithAns)}) !== non-empty ans count (${nonEmptyAnsCount})`
      );
    }

    // 4. Per-block q gaps, missing blocks, and non-resetting numbering (cropped)
    if (mode === "cropped") {
      const byBlock = new Map();
      const missingBlockItems = [];

      for (let i = 0; i < safeItems.length; i++) {
        const it = safeItems[i] ?? {};
        if (typeof it.block !== "number" || !Number.isInteger(it.block)) {
          missingBlockItems.push(i);
          continue;
        }
        const list = byBlock.get(it.block) ?? [];
        list.push({ item: it, index: i });
        byBlock.set(it.block, list);
      }

      if (missingBlockItems.length > 0) {
        errors.push(
          `Missing/non-integer block field at ${missingBlockItems.length} item(s): [${missingBlockItems
            .slice(0, 10)
            .join(", ")}${missingBlockItems.length > 10 ? ", ..." : ""}]`
        );
      }

      const presentBlocks = Array.from(byBlock.keys()).sort((a, b) => a - b);
      const missingBlocks = [0, 1, 2].filter((b) => !byBlock.has(b));
      if (missingBlocks.length > 0) {
        warnings.push(`Missing block(s): [${missingBlocks.join(", ")}]`);
      }

      const blockCounts = presentBlocks.map((b) => byBlock.get(b).length);
      if (blockCounts.length > 1 && new Set(blockCounts).size > 1) {
        warnings.push(`Uneven block sizes: [${blockCounts.join(", ")}]`);
      }

      const blockSubjectMap = new Map();
      for (const b of presentBlocks) {
        const group = byBlock.get(b);
        const subjects = Array.from(
          new Set(
            group
              .map((g) => String(g.item.subject ?? "").trim().toLowerCase())
              .filter(Boolean)
          )
        ).sort();
        blockSubjectMap.set(b, subjects);

        const qValues = [];
        const invalidQItems = [];
        for (const g of group) {
          if (typeof g.item.q === "number" && Number.isInteger(g.item.q) && g.item.q >= 1) {
            qValues.push(g.item.q);
          } else {
            invalidQItems.push(g.index);
          }
        }

        const qMin = qValues.length > 0 ? Math.min(...qValues) : null;
        const qMax = qValues.length > 0 ? Math.max(...qValues) : null;
        const qCounts = new Map();
        for (const q of qValues) qCounts.set(q, (qCounts.get(q) ?? 0) + 1);
        const duplicateQs = Array.from(qCounts.entries())
          .filter(([, c]) => c > 1)
          .map(([q]) => q)
          .sort((a, b) => a - b);

        const resetsToOne = qMin === 1;
        const gapsFromOne = [];
        const gapsInternal = [];
        if (qMin !== null && qMax !== null) {
          for (let n = 1; n <= qMax; n++) {
            if (!qCounts.has(n)) {
              gapsFromOne.push(n);
              if (n > qMin) gapsInternal.push(n);
            }
          }
        }

        if (invalidQItems.length > 0) {
          errors.push(`Block ${b}: invalid/missing integer q at ${invalidQItems.length} item(s)`);
        }
        if (duplicateQs.length > 0) {
          errors.push(`Block ${b}: duplicate q number(s) [${duplicateQs.join(", ")}]`);
        }
        if (qMin !== null && !resetsToOne) {
          warnings.push(`Block ${b} (${subjects.join("/") || "?"}): does not reset to q=1 (starts at q=${qMin}, ends at q=${qMax})`);
        }
        if (gapsInternal.length > 0) {
          warnings.push(
            `Block ${b} (${subjects.join("/") || "?"}): internal q gap(s) [${gapsInternal.join(", ")}]`
          );
        }

        blockReports.push({
          block: b,
          subjects,
          count: group.length,
          qMin,
          qMax,
          resetsToOne,
          gapsInternal,
          gapsFromOne,
          duplicateQs,
          invalidQCount: invalidQItems.length,
        });
      }

      // Informational check for 2022–2026 sequential phy/chem/math tagging mismatch
      const year = parsePaperYear(paperId);
      const isSingleLabel = (b, expected) => {
        const list = blockSubjectMap.get(b);
        return Boolean(list && list.length === 1 && list[0] === expected);
      };
      if (
        year >= 2022 &&
        isSingleLabel(0, "phy") &&
        isSingleLabel(1, "chem") &&
        isSingleLabel(2, "math")
      ) {
        warnings.push(
          "Block labels are sequentially phy/chem/math (2022–2026 booklets are typically ordered math/phy/chem; verify upstream labels)"
        );
      }
    } else if (mode === "full_page_scan") {
      if (nonEmptyAnsCount > 0) {
        warnings.push(`full_page_scan paper unexpectedly has ${nonEmptyAnsCount} non-empty ans value(s)`);
      }
      const pages = safeItems
        .map((it) => it?.page)
        .filter((pg) => typeof pg === "number" && Number.isInteger(pg) && pg >= 1);
      if (pages.length !== safeItems.length) {
        warnings.push(`Missing/non-integer page number on ${safeItems.length - pages.length} scan item(s)`);
      }
      if (pages.length > 0) {
        const pCounts = new Map();
        for (const pg of pages) pCounts.set(pg, (pCounts.get(pg) ?? 0) + 1);
        const dupPages = Array.from(pCounts.entries())
          .filter(([, c]) => c > 1)
          .map(([pg]) => pg)
          .sort((a, b) => a - b);
        const pMin = Math.min(...pages);
        const pMax = Math.max(...pages);
        const pageGaps = [];
        for (let pg = pMin; pg <= pMax; pg++) {
          if (!pCounts.has(pg)) pageGaps.push(pg);
        }
        if (dupPages.length > 0) {
          warnings.push(`Duplicate page number(s): [${dupPages.join(", ")}]`);
        }
        if (pageGaps.length > 0) {
          warnings.push(`Missing page number(s): [${pageGaps.join(", ")}]`);
        }
      }
    }

    paperReports.push({
      paper: paperId,
      mode,
      declaredCount,
      itemsLength: itemsLen,
      countMatches,
      declaredWithAns,
      nonEmptyAnsCount,
      withAnsMatches,
      ansKinds,
      blocks: blockReports,
      errors,
      warnings,
    });
  }

  const totalErrors =
    paperReports.reduce((sum, p) => sum + p.errors.length, 0) +
    duplicatePaperIds.length;
  const totalWarnings = paperReports.reduce((sum, p) => sum + p.warnings.length, 0);

  return {
    totalPapers: papers.length,
    totalItems: paperReports.reduce((sum, p) => sum + p.itemsLength, 0),
    duplicatePaperIds,
    duplicateR2KeyCount: duplicateR2Keys.length,
    duplicateR2Keys,
    emptyR2KeyCount: emptyR2Keys.length,
    emptyR2Keys,
    invalidAnswerCount: invalidAnswers.length,
    invalidAnswers,
    totalErrors,
    totalWarnings,
    papers: paperReports,
  };
}

function printHumanReport(filePath, report) {
  console.log(`Read-only audit of: ${filePath}`);
  console.log(
    `Papers: ${report.totalPapers} | Total items: ${report.totalItems} | Errors: ${report.totalErrors} | Warnings: ${report.totalWarnings}`
  );
  console.log("");

  console.log("1) PER-PAPER INTEGRITY (count === items.length, with_ans === non-empty ans, mode)");
  console.log(
    "paper   | mode           | count  | items  | countOK | with_ans | nonEmpty | ansOK | status"
  );
  console.log("-".repeat(94));
  for (const p of report.papers) {
    const status =
      p.errors.length > 0
        ? `ERROR(${p.errors.length})`
        : p.warnings.length > 0
        ? `WARN(${p.warnings.length})`
        : "OK";
    console.log(
      [
        p.paper.padEnd(7),
        String(p.mode || "?").padEnd(14),
        String(p.declaredCount ?? "?").padStart(6),
        String(p.itemsLength).padStart(6),
        (p.countMatches ? "yes" : "NO").padStart(7),
        String(p.declaredWithAns ?? "?").padStart(8),
        String(p.nonEmptyAnsCount).padStart(8),
        (p.withAnsMatches ? "yes" : "NO").padStart(5),
        status,
      ].join(" | ")
    );
  }

  console.log("\n2) R2_KEY CHECKS (duplicates & empty values)");
  console.log(
    `Empty r2_key values: ${report.emptyR2KeyCount} | Duplicate r2_key values: ${report.duplicateR2KeyCount}`
  );
  for (const e of report.emptyR2Keys) {
    console.log(`  - EMPTY: ${e.paper}[${e.index}] (block=${e.block}, q=${e.q}, page=${e.page})`);
  }
  for (const d of report.duplicateR2Keys) {
    console.log(
      `  - DUP: "${d.r2_key}" in ${d.first.paper}[${d.first.index}] and ${d.duplicate.paper}[${d.duplicate.index}]`
    );
  }

  console.log("\n3) ANSWER FORMAT CHECKS (A-D, multi A,B, [num], [min to max], DROP)");
  console.log(`Invalid non-empty ans values: ${report.invalidAnswerCount}`);
  for (const bad of report.invalidAnswers) {
    console.log(
      `  - INVALID: ${bad.paper}[${bad.index}] (b=${bad.block}, q=${bad.q}) ans=${JSON.stringify(bad.ans)} -> ${bad.reason}`
    );
  }
  const keyedPapers = report.papers.filter((p) => p.nonEmptyAnsCount > 0);
  if (keyedPapers.length > 0) {
    console.log("  Papers with non-empty ans:");
    for (const p of keyedPapers) {
      const k = p.ansKinds;
      console.log(
        `    * ${p.paper}: ${p.nonEmptyAnsCount}/${p.itemsLength} (single=${k.mcq_single}, multi=${k.mcq_multi}, num=${k.num_exact}, range=${k.num_range}, drop=${k.drop}, invalid=${k.invalid})`
      );
    }
  }

  console.log("\n4) CROPPED BLOCK & QUESTION NUMBERING CHECKS");
  const flaggedCropped = report.papers.filter(
    (p) => p.mode === "cropped" && (p.warnings.length > 0 || p.errors.length > 0)
  );
  if (flaggedCropped.length === 0) {
    console.log("  All cropped papers have contiguous 1..N numbering across blocks [0, 1, 2].");
  } else {
    for (const p of flaggedCropped) {
      const blockSummary = p.blocks
        .map(
          (b) =>
            `b${b.block}:${b.subjects.join("/") || "?"}(n=${b.count}, q=${b.qMin ?? "?"}-${b.qMax ?? "?"})`
        )
        .join(" ");
      console.log(`  - ${p.paper}: ${blockSummary}`);
      for (const err of p.errors) console.log(`      [ERROR] ${err}`);
      for (const warn of p.warnings) console.log(`      [WARN]  ${warn}`);
    }
  }

  if (report.duplicatePaperIds.length > 0) {
    console.log("\nDUPLICATE PAPER IDS:");
    for (const dp of report.duplicatePaperIds) {
      console.log(`  - ${dp.paperId} at indices ${dp.firstIndex} and ${dp.duplicateIndex}`);
    }
  }

  console.log(
    `\nSummary: ${report.totalErrors === 0 ? "PASS (no hard errors)" : "FAIL (errors detected)"} — ${report.totalErrors} error(s), ${report.totalWarnings} warning(s).`
  );
}

function main() {
  const { filePath, jsonOutput } = parseArgs(process.argv.slice(2));
  const resolved = path.resolve(process.cwd(), filePath);

  if (!fs.existsSync(resolved)) {
    console.error(`Error: Input file not found: ${resolved}`);
    console.error(
      "Save your R2 snapshot to backups/adv_index/adv_index.2026-12-24.json or pass a path argument."
    );
    process.exit(2);
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved, "utf8"));
  } catch (err) {
    console.error(`Error: Failed to parse JSON at ${resolved}: ${err.message}`);
    process.exit(2);
  }

  let report;
  try {
    report = validateIndex(parsed);
  } catch (err) {
    console.error(`Error: Invalid index structure: ${err.message}`);
    process.exit(2);
  }

  if (jsonOutput) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHumanReport(filePath, report);
  }

  process.exit(report.totalErrors > 0 ? 1 : 0);
}

main();

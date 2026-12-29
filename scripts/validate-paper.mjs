#!/usr/bin/env node
/**
 * Validates one paper folder before uploading to Cloudflare R2 (`lockin-papers`).
 * Usage: node scripts/validate-paper.mjs <path-to-paper-folder>
 * Example: node scripts/validate-paper.mjs r2-sample-paper/main/2025/22-jan-s1
 */
import fs from "node:fs";
import path from "node:path";

const ALLOWED_SUBJECT_FILES = [
  { file: "phy.json", expectedSubject: "Physics" },
  { file: "chem.json", expectedSubject: "Chemistry" },
  { file: "math.json", expectedSubject: "Mathematics" },
];

const ALLOWED_TYPES = new Set(["mcq", "num", "multi"]);
const DATA_IMAGE_REGEX = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const MAX_SUBJECT_BYTES = 12 * 1024 * 1024; // 12 MB warning threshold
const WARN_SUBJECT_BYTES = 4 * 1024 * 1024; // 4 MB warning threshold

function readJson(filePath, errors) {
  if (!fs.existsSync(filePath)) {
    errors.push(`Missing required file: ${path.basename(filePath)}`);
    return null;
  }
  const raw = fs.readFileSync(filePath, "utf8");
  try {
    return { data: JSON.parse(raw), bytes: Buffer.byteLength(raw, "utf8") };
  } catch (err) {
    errors.push(
      `Invalid JSON in ${path.basename(filePath)}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    return null;
  }
}

const folderArg = process.argv[2];
if (!folderArg) {
  console.error("Usage: node scripts/validate-paper.mjs <path-to-paper-folder>");
  process.exit(1);
}

const targetDir = path.resolve(process.cwd(), folderArg);
if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
  console.error(`Directory not found: ${targetDir}`);
  process.exit(1);
}

const errors = [];
const warnings = [];
const fileSizes = [];

// 1. Validate meta.json
const metaEntry = readJson(path.join(targetDir, "meta.json"), errors);
let expectedCount = null;
if (metaEntry) {
  const { data: meta, bytes } = metaEntry;
  fileSizes.push({ name: "meta.json", bytes });

  if (meta.exam !== "JEE Main" && meta.exam !== "JEE Advanced") {
    errors.push(`meta.json: "exam" must be "JEE Main" or "JEE Advanced".`);
  }
  if (!Number.isInteger(meta.year) || meta.year < 2010 || meta.year > 2026) {
    errors.push(`meta.json: "year" must be an integer between 2010 and 2026.`);
  }
  if (typeof meta.date !== "string" || !meta.date.trim()) {
    errors.push(`meta.json: "date" must be a non-empty string.`);
  }
  if (typeof meta.shift !== "string" || !meta.shift.trim()) {
    errors.push(`meta.json: "shift" must be a non-empty string.`);
  }
  if (typeof meta.totalPrinted !== "number" || meta.totalPrinted < 1) {
    errors.push(`meta.json: "totalPrinted" must be a positive number.`);
  }
  if (typeof meta.toAttempt !== "number" || meta.toAttempt < 1) {
    errors.push(`meta.json: "toAttempt" must be a positive number.`);
  }
  if (!meta.marking || typeof meta.marking.mcq !== "string" || typeof meta.marking.num !== "string") {
    errors.push(`meta.json: "marking" must contain string "mcq" and "num" rules (e.g. "+4/-1").`);
  }
  if (!Array.isArray(meta.sections) || meta.sections.length === 0) {
    warnings.push(`meta.json: "sections" array is empty or missing.`);
  }
  if (!Number.isInteger(meta.questionCount) || meta.questionCount < 1) {
    errors.push(`meta.json: "questionCount" must be a positive integer.`);
  } else {
    expectedCount = meta.questionCount;
  }
  if (typeof meta.free !== "boolean") {
    errors.push(`meta.json: "free" must be a boolean.`);
  }
}

// 2. Validate phy.json, chem.json, math.json
let totalQuestions = 0;
const seenNumbers = new Set();

for (const spec of ALLOWED_SUBJECT_FILES) {
  const entry = readJson(path.join(targetDir, spec.file), errors);
  if (!entry) continue;
  const { data, bytes } = entry;
  fileSizes.push({ name: spec.file, bytes });

  if (bytes > MAX_SUBJECT_BYTES) {
    errors.push(
      `${spec.file}: File size ${(bytes / (1024 * 1024)).toFixed(2)} MB exceeds ${MAX_SUBJECT_BYTES / (1024 * 1024)} MB safety limit.`
    );
  } else if (bytes > WARN_SUBJECT_BYTES) {
    warnings.push(
      `${spec.file}: Large file (${(bytes / (1024 * 1024)).toFixed(2)} MB). Consider compressing images to WebP.`
    );
  }

  if (data.subject !== spec.expectedSubject) {
    errors.push(
      `${spec.file}: Expected "subject": "${spec.expectedSubject}", got "${String(data.subject)}".`
    );
  }

  if (!Array.isArray(data.questions)) {
    errors.push(`${spec.file}: "questions" must be an array.`);
    continue;
  }

  data.questions.forEach((q, idx) => {
    const label = `${spec.file} questions[${idx}]`;
    if (!q || typeof q !== "object") {
      errors.push(`${label}: Must be an object.`);
      return;
    }
    if (!Number.isInteger(q.n) || q.n < 1) {
      errors.push(`${label}: Missing positive integer "n".`);
    } else if (seenNumbers.has(q.n)) {
      warnings.push(`${label}: Duplicate question number n=${q.n} across paper.`);
    } else {
      seenNumbers.add(q.n);
    }

    if (typeof q.section !== "string" || !q.section.trim()) {
      errors.push(`${label}: Missing string "section".`);
    }
    if (!ALLOWED_TYPES.has(q.type)) {
      errors.push(`${label}: "type" must be "mcq", "num", or "multi".`);
    }
    if (typeof q.img !== "string" || !q.img.trim()) {
      errors.push(`${label}: Missing non-empty string "img".`);
    } else if (DATA_IMAGE_REGEX.test(q.img)) {
      if (!q.img.startsWith("data:image/webp;base64,")) {
        warnings.push(
          `${label}: Image is not WebP. Converting to WebP is recommended for smaller payloads.`
        );
      }
    } else if (/\.(webp|png|jpe?g)$/i.test(q.img.trim())) {
      const rel = q.img.trim().replace(/^\/+/, "");
      const candidates = [
        path.join(targetDir, rel),
        path.join(targetDir, "image", path.basename(rel)),
        path.join(targetDir, "images", path.basename(rel)),
      ];
      if (!candidates.some((p) => fs.existsSync(p))) {
        errors.push(`${label}: Referenced image file not found: "${q.img}".`);
      }
      if (!rel.toLowerCase().endsWith(".webp")) {
        warnings.push(
          `${label}: Image "${rel}" is not WebP. Converting to WebP is recommended.`
        );
      }
    } else {
      errors.push(
        `${label}: "img" must be a valid base64 data URI or relative image path (e.g. "image/q1.webp").`
      );
    }

    if (!q.isDropped && (typeof q.ans !== "string" || !q.ans.trim())) {
      warnings.push(`${label}: Missing "ans" (paper will need answer key before official auto-scoring).`);
    } else if (typeof q.ans === "string" && q.ans.trim() && q.type === "mcq" && !/^[A-D]$/i.test(q.ans.trim())) {
      errors.push(`${label}: MCQ answer "${q.ans}" must be A, B, C, or D.`);
    } else if (typeof q.ans === "string" && q.ans.trim() && q.type === "multi" && !/^[A-D](\s*,\s*[A-D])*$/i.test(q.ans.trim())) {
      errors.push(`${label}: Multi-correct answer "${q.ans}" must be comma-separated letters like "A,C".`);
    } else if (typeof q.ans === "string" && q.ans.trim() && q.type === "num" && !Number.isFinite(Number(q.ans.trim())) && !/^[+-]?\d+(?:\.\d+)?\s+to\s+[+-]?\d+(?:\.\d+)?$/i.test(q.ans.trim())) {
      errors.push(`${label}: Numerical answer "${q.ans}" must parse as a finite number.`);
    }

    totalQuestions += 1;
  });
}

if (expectedCount !== null && totalQuestions !== expectedCount) {
  errors.push(
    `Question count mismatch: meta.json says ${expectedCount}, but subject files contain ${totalQuestions}.`
  );
}

console.log(`\nPaper validation: ${folderArg}`);
console.log(`Total questions found: ${totalQuestions}`);
console.log("File sizes:");
for (const f of fileSizes) {
  console.log(`  - ${f.name}: ${(f.bytes / 1024).toFixed(1)} KB`);
}

if (warnings.length > 0) {
  console.log("\nWarnings:");
  warnings.forEach((w) => console.log(`  [WARN] ${w}`));
}

if (errors.length > 0) {
  console.error("\nErrors:");
  errors.forEach((e) => console.error(`  [FAIL] ${e}`));
  process.exit(1);
}

console.log("\nPASS: Paper folder is valid and ready to upload to R2.\n");

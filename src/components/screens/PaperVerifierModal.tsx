import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  Play,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  PaperValidationResult,
  clearCustomShiftPaper,
  generateOfficialPaperTemplate,
  getCustomShiftPaper,
  getPaperSlug,
  saveCustomShiftPaper,
  validateOfficialPaperJson,
} from "../../data/paperEngine";
import { ExamType, JeeQuestion } from "../../data/jeeTypes";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface PaperVerifierModalProps {
  isOpen: boolean;
  onClose: () => void;
  exam: ExamType;
  year: number;
  shift: string;
  onSaved: (count: number) => void;
  onLaunchVerified: () => void;
  reducedMotion?: boolean;
}

export const PaperVerifierModal: React.FC<PaperVerifierModalProps> = ({
  isOpen,
  onClose,
  exam,
  year,
  shift,
  onSaved,
  onLaunchVerified,
  reducedMotion = false,
}) => {
  const slug = getPaperSlug(exam, year, shift);
  const [rawText, setRawText] = useState("");
  const [validation, setValidation] = useState<PaperValidationResult | null>(
    null
  );
  const [hasExistingCustom, setHasExistingCustom] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const existing = getCustomShiftPaper(exam, year, shift);
    setHasExistingCustom(Boolean(existing && existing.length > 0));
    if (existing && existing.length > 0) {
      const formatted = JSON.stringify({ questions: existing }, null, 2);
      setRawText(formatted);
      setValidation(validateOfficialPaperJson(formatted));
    } else {
      const template = generateOfficialPaperTemplate(exam, year, shift);
      setRawText(template);
      setValidation(validateOfficialPaperJson(template));
    }
  }, [isOpen, exam, year, shift]);

  const handleTextChange = (val: string) => {
    setRawText(val);
    setValidation(validateOfficialPaperJson(val));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      handleTextChange(text);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleDownloadTemplate = () => {
    const content =
      validation?.valid && validation.questions.length > 0
        ? rawText
        : generateOfficialPaperTemplate(exam, year, shift);
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = slug;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveToPaperBank = () => {
    if (!validation?.valid || validation.questions.length === 0) return;
    saveCustomShiftPaper(exam, year, shift, validation.questions);
    setHasExistingCustom(true);
    onSaved(validation.questions.length);
  };

  const handleClearCustom = () => {
    clearCustomShiftPaper(exam, year, shift);
    setHasExistingCustom(false);
    const template = generateOfficialPaperTemplate(exam, year, shift);
    setRawText(template);
    setValidation(validateOfficialPaperJson(template));
  };

  const formatAnswerSummary = (q: JeeQuestion) => {
    if (q.isDropped) return `Bonus (+${q.marksCorrect})`;
    if (q.kind === "numeric") return q.correctNumeric ?? "—";
    return (
      q.correctIndices?.map((i) => String.fromCharCode(65 + i)).join(", ") ?? "—"
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="paper-verifier-title"
        >
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 14 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 10 }
            }
            transition={PIECE_MOTION.calm}
            className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-[28px] glass-panel-strong p-5 sm:p-7 shadow-2xl space-y-5"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close paper verifier"
              className="absolute top-5 right-5 w-9 h-9 rounded-full bg-black/8 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="pr-10">
              <div className="flex items-center gap-2 text-xs font-bold text-[#2E8BFF]">
                <FileJson className="w-4 h-4" />
                <span>Official NTA / IIT Paper JSON Importer & Verifier</span>
              </div>
              <h2
                id="paper-verifier-title"
                className="mt-1 font-display text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]"
              >
                {exam} · {year} ({shift})
              </h2>
              <p className="mt-1 text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65 font-mono-num">
                Target static file path: /public/papers/{slug}
              </p>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="px-3.5 py-2 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-105 transition">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .json File</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-3.5 py-2 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:border-black/25 dark:hover:border-white/25"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {slug}</span>
              </button>

              {hasExistingCustom && (
                <button
                  type="button"
                  onClick={handleClearCustom}
                  className="px-3.5 py-2 rounded-xl bg-[#FF2A1F]/12 text-[#FF2A1F] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reset Saved Override</span>
                </button>
              )}
            </div>

            {/* Two-Column Editor & Line-by-Line Validator */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 block">
                  Paste or Edit Official Paper JSON
                </span>
                <textarea
                  value={rawText}
                  onChange={(e) => handleTextChange(e.target.value)}
                  spellCheck={false}
                  rows={14}
                  className="w-full rounded-2xl p-3.5 bg-white/85 dark:bg-[#111114] border border-black/12 dark:border-white/15 font-mono-num text-[11px] leading-relaxed text-[#141414] dark:text-[#F4F3EF] focus:outline-none focus:ring-2 focus:ring-[#2E8BFF]"
                />
              </div>

              <div className="space-y-3">
                <span className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 block">
                  Line-by-Line NTA Key & Schema Inspection
                </span>

                {validation && (
                  <div className="rounded-2xl p-4 bg-black/4 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-3 max-h-[300px] overflow-y-auto">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                          validation.valid
                            ? "text-[#00C4A7]"
                            : "text-[#FF2A1F]"
                        }`}
                      >
                        {validation.valid ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              Valid ({validation.questions.length} Questions)
                            </span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-4 h-4" />
                            <span>
                              {validation.errors.length} Schema Error(s)
                            </span>
                          </>
                        )}
                      </span>

                      <span className="font-mono-num text-[11px] text-[#141414]/65 dark:text-[#F4F3EF]/65">
                        P:{validation.countsBySubject.Physics} · C:
                        {validation.countsBySubject.Chemistry} · M:
                        {validation.countsBySubject.Mathematics}
                      </span>
                    </div>

                    {validation.errors.length > 0 && (
                      <ul className="space-y-1 text-xs text-[#FF2A1F] font-medium">
                        {validation.errors.slice(0, 8).map((err) => (
                          <li key={err}>• {err}</li>
                        ))}
                      </ul>
                    )}

                    {validation.valid && (
                      <div className="space-y-2">
                        {validation.questions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="p-2.5 rounded-xl bg-white/75 dark:bg-[#18181C] border border-black/8 dark:border-white/10 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 font-mono-num">
                              <span className="font-bold text-[#2E8BFF]">
                                Q{idx + 1} · {q.subject}
                                {q.section ? ` (Sec ${q.section})` : ""}
                              </span>
                              <span className="font-bold text-[#00C4A7]">
                                Key: {formatAnswerSummary(q)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#141414]/80 dark:text-[#F4F3EF]/80 line-clamp-2">
                              {q.prompt}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-[#141414]/60 dark:text-[#F4F3EF]/60 leading-relaxed">
                  Tip: Once verified line-by-line, click{" "}
                  <strong>Download {slug}</strong> and place it inside your
                  project&apos;s{" "}
                  <code className="font-mono-num">public/papers/</code> folder
                  before pushing to GitHub/Cloudflare so every student loads it
                  on demand.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={!validation?.valid}
                onClick={handleSaveToPaperBank}
                className="px-4 py-2.5 rounded-xl glass-panel text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Save to Browser Test Bank
              </button>
              <button
                type="button"
                disabled={!validation?.valid}
                onClick={() => {
                  handleSaveToPaperBank();
                  onClose();
                  onLaunchVerified();
                }}
                className="px-5 py-2.5 rounded-xl bg-[#00C4A7] text-[#141414] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Save & Launch CBT Now</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

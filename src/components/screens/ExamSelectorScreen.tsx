import React from "react";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { ExamType } from "../../data/jeeTypes";
import { ParallaxCard } from "../swiftpieces/ParallaxCard";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface ExamSelectorScreenProps {
  branch: "mock" | "pyq";
  onBack: () => void;
  onSelectExam: (exam: ExamType) => void;
  reducedMotion?: boolean;
}

export const ExamSelectorScreen: React.FC<ExamSelectorScreenProps> = ({
  branch,
  onBack,
  onSelectExam,
  reducedMotion = false,
}) => {
  const branchLabel = branch === "mock" ? "Mock Test" : "PYQ Practice";

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-24"
    >
      <div className="mb-6">
        <MagneticBackButton
          label="Back to JEE Modes"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />
      </div>

      <div className="mb-8">
        <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1.5">
          Step 2 · Select Target Exam ({branchLabel})
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
          Choose JEE Mains or JEE Advanced
        </h2>
        <p className="mt-2 text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65 max-w-xl">
          {branch === "mock"
            ? "Next step: Pick your 2010–2026 Year-Wise Question Paper and launch the timed CBT exam."
            : "Next step: Pick Physics, Chemistry, or Maths and practice with Timer or Without Timer."}
        </p>
      </div>

      {/* SwiftPieces ParallaxCards for JEE Mains & JEE Advanced */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <ParallaxCard
          eyebrow="Exam 01"
          title="JEE Mains"
          wordmark="MAIN"
          metadata={
            branch === "mock"
              ? ["2010–2026 Papers", "Year-Wise CBT", "+4 / −1"]
              : ["2010–2026 PYQs", "Maths · Physics · Chem", "Timer / Untimed"]
          }
          skyColor="#2E8BFF"
          sunColor="#FFC21A"
          inkColor="#141414"
          onClick={() => onSelectExam("JEE Main")}
          reducedMotion={reducedMotion}
        />

        <ParallaxCard
          eyebrow="Exam 02"
          title="JEE Advanced"
          wordmark="ADV"
          metadata={
            branch === "mock"
              ? ["2010–2026 Papers", "Paper 1 & Paper 2", "Multi-Correct"]
              : ["2010–2026 PYQs", "Maths · Physics · Chem", "Timer / Untimed"]
          }
          skyColor="#00C4A7"
          sunColor="#FF2A1F"
          inkColor="#141414"
          onClick={() => onSelectExam("JEE Advanced")}
          reducedMotion={reducedMotion}
        />
      </div>
    </motion.section>
  );
};

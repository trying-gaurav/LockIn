import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, BookOpen, MonitorCheck } from "lucide-react";
import { FlipCard } from "../swiftpieces/FlipCard";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { StretchHeader } from "../swiftpieces/StretchHeader";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface ModeHubScreenProps {
  onBack: () => void;
  onSelectBranch: (branch: "mock" | "pyq") => void;
  reducedMotion?: boolean;
}

export const ModeHubScreen: React.FC<ModeHubScreenProps> = ({
  onBack,
  onSelectBranch,
  reducedMotion = false,
}) => {
  const [flipPreview, setFlipPreview] = useState(false);

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-24 space-y-6"
    >
      <div>
        <MagneticBackButton
          label="Back to All Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* SwiftPieces StretchHeader Section using Website Palette */}
      <StretchHeader
        eyebrow="JEE Practice Roadmap · Choose Mode"
        title="Mock Test or PYQ Practice"
        primaryColor={flipPreview ? "#00C4A7" : "#2E8BFF"}
        accentDiscColor={flipPreview ? "#FF005C" : "#FFC21A"}
        stats={[
          { value: "2010–2026", label: "Archive Years" },
          { value: "+4 / −1", label: "NTA Marking" },
        ]}
        reducedMotion={reducedMotion}
      />

      {/* Primary Flowchart Branch: MOCK vs PYQ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          whileHover={reducedMotion ? undefined : { y: -3 }}
          transition={PIECE_MOTION.responsive}
          onMouseEnter={() => setFlipPreview(false)}
          className="glass-panel-strong rounded-[26px] p-6 sm:p-7 flex flex-col justify-between shadow-[0_14px_34px_rgba(0,0,0,0.08)]"
        >
          <div>
            <div className="flex items-center justify-between gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#FFC21A] text-[#141414] flex items-center justify-center shadow-sm">
                <MonitorCheck className="w-6 h-6" />
              </div>
              <span className="text-xs font-mono-num font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Exam → Year Carousel → Timer → Report
              </span>
            </div>

            <h2 className="mt-5 font-display text-3xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
              Mock Test
            </h2>
            <p className="mt-2 text-sm text-[#141414]/70 dark:text-[#F4F3EF]/70 leading-relaxed">
              Pick JEE Mains or JEE Advanced, swipe Year-Wise Question Papers
              (2010–2026) in the DepthCarousel, set minutes with ScrubStepper,
              and launch the CBT exam.
            </p>
          </div>

          <motion.button
            type="button"
            onClick={() => onSelectBranch("mock")}
            whileTap={reducedMotion ? undefined : { scale: 0.97 }}
            transition={PIECE_MOTION.tight}
            className="mt-6 w-full py-3.5 px-5 rounded-xl bg-[#FFC21A] text-[#141414] text-sm font-bold flex items-center justify-center gap-2 shadow-md hover:brightness-105 transition cursor-pointer"
          >
            <span>Enter Mock Test Flow</span>
            <ArrowRight className="w-4 h-4" />
          </motion.button>
        </motion.div>

        <motion.div
          whileHover={reducedMotion ? undefined : { y: -3 }}
          transition={PIECE_MOTION.responsive}
          onMouseEnter={() => setFlipPreview(true)}
          className="glass-panel-strong rounded-[26px] p-6 sm:p-7 flex flex-col justify-between shadow-[0_14px_34px_rgba(0,0,0,0.08)]"
        >
          <div>
            <div className="flex items-center justify-between gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#2E8BFF] text-white flex items-center justify-center shadow-sm">
                <BookOpen className="w-6 h-6" />
              </div>
              <span className="text-xs font-mono-num font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Exam → Chapters → Timer / Untimed → Report
              </span>
            </div>

            <h2 className="mt-5 font-display text-3xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
              PYQ Practice
            </h2>
            <p className="mt-2 text-sm text-[#141414]/70 dark:text-[#F4F3EF]/70 leading-relaxed">
              Pick JEE Mains or JEE Advanced, choose Physics, Chemistry, or
              Maths and swipe chapters in the DepthCarousel—then choose Timer or
              Without Timer.
            </p>
          </div>

          <motion.button
            type="button"
            onClick={() => onSelectBranch("pyq")}
            whileTap={reducedMotion ? undefined : { scale: 0.97 }}
            transition={PIECE_MOTION.tight}
            className="mt-6 w-full py-3.5 px-5 rounded-xl bg-[#2E8BFF] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md hover:brightness-105 transition cursor-pointer"
          >
            <span>Enter PYQ Practice Flow</span>
            <ArrowRight className="w-4 h-4" />
          </motion.button>
        </motion.div>
      </div>

      {/* SwiftPieces FlipCard Comparison */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-6 glass-panel rounded-[26px] p-6">
        <div className="max-w-md">
          <h3 className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
            Interactive Mode FlipCard
          </h3>
          <p className="mt-1 text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65">
            Tap or toggle the card to compare Mock Exam simulation vs. Subject
            & Chapter PYQ Practice.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFlipPreview(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                !flipPreview
                  ? "bg-[#FFC21A] text-[#141414]"
                  : "bg-black/6 dark:bg-white/10"
              }`}
            >
              Mock Card
            </button>
            <button
              type="button"
              onClick={() => setFlipPreview(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                flipPreview
                  ? "bg-[#2E8BFF] text-white"
                  : "bg-black/6 dark:bg-white/10"
              }`}
            >
              PYQ Card
            </button>
          </div>
        </div>

        <FlipCard
          isFlipped={flipPreview}
          onFlip={setFlipPreview}
          reducedMotion={reducedMotion}
          className="w-full max-w-[380px] h-[200px]"
          front={
            <div className="w-full h-full bg-[#FFC21A] text-[#141414] p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider uppercase">
                <span>MOCK TEST</span>
                <span className="font-mono-num">2010–2026</span>
              </div>
              <div>
                <div className="font-display text-3xl font-bold tracking-tight">
                  Mock Exam
                </div>
                <p className="mt-1 text-xs font-semibold opacity-75">
                  Full year-wise papers with NTA CBT timer & scoring
                </p>
              </div>
            </div>
          }
          back={
            <div className="w-full h-full bg-[#00C4A7] text-[#141414] p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider uppercase">
                <span>PYQ PRACTICE</span>
                <span className="font-mono-num">P · C · M</span>
              </div>
              <div>
                <div className="font-display text-2xl font-bold tracking-tight">
                  Chapter-Wise PYQs
                </div>
                <p className="mt-1 text-xs font-semibold opacity-80">
                  Physics, Chemistry & Maths with Timer or Without Timer
                </p>
              </div>
            </div>
          }
        />
      </div>
    </motion.section>
  );
};

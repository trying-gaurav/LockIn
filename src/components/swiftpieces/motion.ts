import type { Transition } from "framer-motion";

/**
 * SwiftPieces Motion Language translated for Framer Motion
 * - tight: fast zero-bounce touch/press feedback (0.14s)
 * - responsive: snappy detent/navigation transition (0.32s, bounce 0.25)
 * - elastic: springy release/settle (0.42s, bounce 0.38)
 * - calm: smooth surface reveal (0.5s, bounce 0.2)
 * - expressive: celebratory feedback (0.48s, bounce 0.48)
 */
export const PIECE_MOTION = {
  tight: {
    type: "spring",
    duration: 0.14,
    bounce: 0,
  } satisfies Transition,

  responsive: {
    type: "spring",
    duration: 0.32,
    bounce: 0.25,
  } satisfies Transition,

  elastic: {
    type: "spring",
    duration: 0.42,
    bounce: 0.38,
  } satisfies Transition,

  calm: {
    type: "spring",
    duration: 0.5,
    bounce: 0.2,
  } satisfies Transition,

  expressive: {
    type: "spring",
    duration: 0.48,
    bounce: 0.48,
  } satisfies Transition,

  liquidSplit: {
    type: "spring",
    duration: 0.62,
    bounce: 0.22,
  } satisfies Transition,

  liquidHome: {
    type: "spring",
    duration: 0.5,
    bounce: 0,
  } satisfies Transition,

  still: {
    duration: 0.18,
    ease: "easeOut",
  } satisfies Transition,

  clockSwitch: {
    type: "spring",
    duration: 0.18,
    bounce: 0.06,
  } satisfies Transition,

  walletLift: {
    type: "spring",
    stiffness: 420,
    damping: 30,
    mass: 0.78,
  } satisfies Transition,

  walletMorph: {
    type: "spring",
    stiffness: 330,
    damping: 31,
    mass: 0.85,
  } satisfies Transition,

  walletMelt: {
    duration: 0.2,
    ease: [0.22, 1, 0.36, 1],
  } satisfies Transition,
};

export function rubberBand(
  overshoot: number,
  limit: number,
  coefficient = 0.55
): number {
  if (limit <= 0 || overshoot === 0) return 0;
  const banded =
    (1 - 1 / ((Math.abs(overshoot) * coefficient) / limit + 1)) * limit;
  return overshoot < 0 ? -banded : banded;
}

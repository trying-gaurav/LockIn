import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import {
  Crown,
  Loader2,
  LogOut,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { auth, googleProvider } from "../../firebase";
import { StudentProfile, TargetExamPref } from "../../data/jeeTypes";
import {
  getSubscriptionCountdown,
  isAdminEmail,
  normalizeEmail,
} from "../../data/storageRepo";
import { BrandWordmark } from "../BrandWordmark";
import { PIECE_MOTION } from "../swiftpieces/motion";

export interface AuthOverrides {
  name?: string;
  targetExam?: TargetExamPref;
}

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: "signin" | "signup";
  onClose: () => void;
  user: StudentProfile | null;
  onAuthSuccess: (overrides?: AuthOverrides) => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
  isSubscribed: boolean;
  subscribedPlanName: string | null;
  planExpiry?: number | null;
  nowTick?: number;
  trialHoursLeft: number;
  isTrialLocked: boolean;
  onOpenPaywall: () => void;
  reducedMotion?: boolean;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: string }).code || "")
      : "";

  switch (code) {
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before completing.";
    case "auth/popup-blocked":
      return "Sign-in popup was blocked by your browser. Please allow popups or use Email & Password.";
    case "auth/unauthorized-domain":
      return "This app domain is not yet added under Firebase Authentication → Settings → Authorized domains.";
    case "auth/operation-not-allowed":
      return "Enable Google and Email/Password sign-in providers in Firebase Console (lockin-8bafe).";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Switch to Sign In.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/network-request-failed":
      return "Network error contacting Firebase Auth. Please check your connection.";
    default:
      return err instanceof Error && err.message
        ? err.message
        : "Authentication failed. Please try again.";
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode = "signin",
  onClose,
  user,
  onAuthSuccess,
  onSignOut,
  isSubscribed,
  subscribedPlanName,
  planExpiry = null,
  nowTick,
  trialHoursLeft,
  isTrialLocked,
  onOpenPaywall,
  reducedMotion = false,
}) => {
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [targetExam, setTargetExam] = useState<TargetExamPref>("Both");
  const [submitting, setSubmitting] = useState<"idle" | "email" | "google">(
    "idle"
  );
  const [error, setError] = useState("");

  React.useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError("");
      setPassword("");
    }
  }, [isOpen, initialMode]);

  const userIsAdmin = isAdminEmail(user?.email ?? user?.contact);

  const handleGoogleSignIn = async () => {
    setError("");
    setSubmitting("google");
    try {
      await signInWithPopup(auth, googleProvider);
      await onAuthSuccess({
        targetExam,
      });
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting("idle");
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    const cleanName =
      name.trim() || cleanEmail.split("@")[0] || "JEE Aspirant";

    setSubmitting("email");
    setError("");
    try {
      if (mode === "signup") {
        const cred = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        if (cleanName && cred.user) {
          await updateProfile(cred.user, { displayName: cleanName }).catch(
            () => undefined
          );
        }
        await onAuthSuccess({
          name: cleanName,
          targetExam,
        });
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        await onAuthSuccess({
          name: name.trim() || undefined,
          targetExam,
        });
      }
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting("idle");
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={PIECE_MOTION.calm}
            className="relative w-full max-w-md rounded-[28px] glass-panel-strong dark:bg-[#050505]/95 p-6 sm:p-7 shadow-2xl border border-black/10 dark:border-white/12"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account dialog"
              className="absolute top-5 right-5 w-9 h-9 rounded-full bg-black/8 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {user ? (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-semibold text-[#00C4A7] flex items-center gap-1.5">
                    {userIsAdmin ? (
                      <>
                        <ShieldCheck className="w-4 h-4 text-[#2E8BFF]" />
                        <span className="text-[#2E8BFF]">
                          Administrator · Unlimited Cloud Access
                        </span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-4 h-4" />
                        <span>Synced Cloud Session</span>
                      </>
                    )}
                  </div>
                  <h2
                    id="auth-modal-title"
                    className="mt-1 font-display text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]"
                  >
                    {user.name}
                  </h2>
                  <p className="text-xs text-[#141414]/60 dark:text-[#F4F3EF]/60">
                    {user.email || user.contact} · Target:{" "}
                    {user.targetExam || "Both"}
                  </p>
                </div>

                {/* Hide all trial/subscription/upgrade UI for admin */}
                {!userIsAdmin && (() => {
                  const countdown = getSubscriptionCountdown(
                    planExpiry ?? user.planExpiry,
                    nowTick ?? Date.now()
                  );
                  return (
                    <div className="p-4 rounded-2xl bg-black/5 dark:bg-white/6 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
                          Access Status
                        </span>
                        <span className="font-mono-num text-xs font-bold text-right">
                          {isSubscribed ? (
                            <span className="text-[#00C4A7]">
                              {subscribedPlanName ?? "Active Pass"}
                              {countdown && !countdown.expired
                                ? ` · ${countdown.shortLabel}`
                                : ""}
                            </span>
                          ) : isTrialLocked ? (
                            <span className="text-[#FF2A1F]">
                              24h Trial Expired
                            </span>
                          ) : (
                            <span className="text-[#FFC21A]">
                              {trialHoursLeft.toFixed(1)}h left in 24h trial
                            </span>
                          )}
                        </span>
                      </div>

                      {isSubscribed && countdown && !countdown.expired && (
                        <div className="text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55 text-right">
                          Valid till {countdown.validTillLabel}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPaywall();
                        }}
                        className={`w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 ${
                          isSubscribed
                            ? "bg-black/8 dark:bg-white/12 text-[#141414] dark:text-[#F4F3EF]"
                            : "bg-[#2E8BFF] text-white"
                        }`}
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>
                          {isSubscribed
                            ? "View Pricing & All Passes"
                            : "Upgrade Pass (Plans from ₹34)"}
                        </span>
                      </button>
                    </div>
                  );
                })()}

                <button
                  type="button"
                  onClick={async () => {
                    await onSignOut();
                    onClose();
                  }}
                  className="w-full py-3 rounded-xl border border-black/12 dark:border-white/15 text-xs font-semibold text-[#FF2A1F] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div>
                <h2
                  id="auth-modal-title"
                  className="font-display text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]"
                >
                  {mode === "signin" ? (
                    <>
                      Sign In to <BrandWordmark />
                    </>
                  ) : (
                    "Create Student Account"
                  )}
                </h2>
                <p className="mt-1 text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65">
                  Sync streaks, mock attempts, and your Mistake Notebook securely across devices.
                </p>

                {/* Google Sign-In */}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={submitting !== "idle"}
                  className="mt-4 w-full h-11 rounded-xl bg-white dark:bg-[#0D0D10] border border-black/12 dark:border-white/15 hover:border-[#2E8BFF]/60 text-xs sm:text-sm font-semibold text-[#141414] dark:text-[#F4F3EF] flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting === "google" ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#2E8BFF]" />
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.18 7.21 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.49 0 8.96 0 10.68s.37 3.19 1.03 4.5l4-3.14z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.82 1.03 6.86l4 3.14C6.01 6.94 8.76 4.75 12 4.75z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>

                <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#141414]/40 dark:text-[#F4F3EF]/40">
                  <div className="flex-1 h-px bg-black/10 dark:bg-white/10" />
                  <span>or email</span>
                  <div className="flex-1 h-px bg-black/10 dark:bg-white/10" />
                </div>

                {/* Mode Switcher */}
                <div className="inline-flex p-1 rounded-xl bg-black/6 dark:bg-white/8">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setError("");
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      mode === "signin"
                        ? "bg-white dark:bg-[#121214] shadow-sm"
                        : "opacity-65"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setError("");
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      mode === "signup"
                        ? "bg-white dark:bg-[#121214] shadow-sm"
                        : "opacity-65"
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={handleEmailSubmit} className="mt-3.5 space-y-3">
                  {mode === "signup" && (
                    <label className="block">
                      <span className="text-[11px] font-semibold opacity-70 block mb-1">
                        Full Name
                      </span>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full h-11 px-3.5 rounded-xl bg-white/80 dark:bg-[#0A0A0A] border border-black/12 dark:border-white/15 text-sm text-[#141414] dark:text-[#F4F3EF]"
                      />
                    </label>
                  )}

                  <label className="block">
                    <span className="text-[11px] font-semibold opacity-70 block mb-1">
                      Target Exam
                    </span>
                    <select
                      value={targetExam}
                      onChange={(e) =>
                        setTargetExam(e.target.value as TargetExamPref)
                      }
                      className="w-full h-11 px-3.5 rounded-xl bg-white/80 dark:bg-[#0A0A0A] border border-black/12 dark:border-white/15 text-sm text-[#141414] dark:text-[#F4F3EF]"
                    >
                      <option value="Both">JEE Main &amp; JEE Advanced</option>
                      <option value="JEE Main">JEE Main</option>
                      <option value="JEE Advanced">JEE Advanced</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-semibold opacity-70 block mb-1">
                      Email Address
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@example.com"
                      required
                      className="w-full h-11 px-3.5 rounded-xl bg-white/80 dark:bg-[#0A0A0A] border border-black/12 dark:border-white/15 text-sm text-[#141414] dark:text-[#F4F3EF]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-semibold opacity-70 block mb-1">
                      Password
                    </span>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      className="w-full h-11 px-3.5 rounded-xl bg-white/80 dark:bg-[#0A0A0A] border border-black/12 dark:border-white/15 text-sm text-[#141414] dark:text-[#F4F3EF]"
                    />
                  </label>

                  {error && (
                    <p className="text-xs font-semibold text-[#FF2A1F] leading-relaxed">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting !== "idle"}
                    className="w-full py-3 rounded-xl bg-[#2E8BFF] text-white text-sm font-semibold cursor-pointer disabled:opacity-60 hover:brightness-105 transition flex items-center justify-center gap-2"
                  >
                    {submitting === "email" && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>
                      {submitting === "email"
                        ? "Authenticating..."
                        : mode === "signin"
                        ? "Sign In with Email"
                        : "Create Account & Start 24h Trial"}
                    </span>
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

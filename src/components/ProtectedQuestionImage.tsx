import React, { useEffect, useState } from "react";
import { getAuth, onAuthStateChanged, User } from "firebase/auth";

interface ProtectedQuestionImageProps {
  src: string;
  alt: string;
  watermarkText?: string;
  className?: string;
  maxHeightClassName?: string;
}

function getCurrentFirebaseUser(): Promise<User | null> {
  try {
    const auth = getAuth();
    if (auth.currentUser) {
      return Promise.resolve(auth.currentUser);
    }
    return new Promise((resolve) => {
      const unsub = onAuthStateChanged(
        auth,
        (user) => {
          unsub();
          resolve(user);
        },
        () => {
          unsub();
          resolve(null);
        }
      );
      setTimeout(() => {
        unsub();
        resolve(auth.currentUser || null);
      }, 2500);
    });
  } catch {
    return Promise.resolve(null);
  }
}

function getStoredAuthToken(): string {
  try {
    const keys = [
      "lockin_auth_token",
      "authToken",
      "firebase_id_token",
      "idToken",
    ];
    for (const key of keys) {
      const val =
        window.sessionStorage?.getItem(key) ||
        window.localStorage?.getItem(key) ||
        "";
      if (val.trim()) return val.trim();
    }
  } catch {
    // Ignore storage access errors
  }
  return "";
}

export const ProtectedQuestionImage: React.FC<ProtectedQuestionImageProps> = ({
  src,
  alt,
  watermarkText,
  className = "",
  maxHeightClassName = "max-h-[420px]",
}) => {
  const safeWatermark = (watermarkText || "").trim();
  const isProxiedApiImage =
    src.startsWith("/api/paper-image") || src.includes("/api/paper-image?");
  const [resolvedSrc, setResolvedSrc] = useState<string>(
    isProxiedApiImage ? "" : src
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isProxiedApiImage) {
      setResolvedSrc(src);
      setFailed(false);
      return;
    }

    let cancelled = false;
    let objectUrl = "";

    const loadAuthenticatedImage = async () => {
      setFailed(false);
      setResolvedSrc("");

      try {
        const headers: Record<string, string> = {};
        const user = await getCurrentFirebaseUser();
        let token = "";

        if (user) {
          token = await user.getIdToken();
        }
        if (!token) {
          token = getStoredAuthToken();
        }

        if (token) {
          headers.Authorization = `Bearer ${token}`;
          headers["X-Firebase-Id-Token"] = token;
        }

        const res = await fetch(src, {
          method: "GET",
          headers,
          credentials: "same-origin",
          cache: "no-store",
        });

        if (!res.ok) {
          if (!cancelled) setFailed(true);
          return;
        }

        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setResolvedSrc(objectUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    loadAuthenticatedImage();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src, isProxiedApiImage]);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`relative select-none overflow-hidden rounded-2xl border border-black/10 dark:border-white/15 bg-white p-2 sm:p-3 w-full ${className}`}
      style={{
        WebkitUserSelect: "none",
        userSelect: "none",
        WebkitTouchCallout: "none",
      }}
    >
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={alt}
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          className={`w-full ${maxHeightClassName} object-contain rounded-lg pointer-events-none select-none`}
        />
      ) : failed ? (
        <div className="w-full h-44 rounded-lg bg-slate-100 text-slate-600 text-sm flex items-center justify-center">
          Unable to load question image (auth/access denied).
        </div>
      ) : (
        <div
          className={`w-full ${maxHeightClassName} h-44 rounded-lg bg-slate-100 animate-pulse`}
        />
      )}

      {safeWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden grid grid-cols-2 sm:grid-cols-3 content-around justify-items-center gap-4 p-4"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <span
              key={idx}
              className="font-mono-num text-[11px] sm:text-xs font-semibold tracking-wider text-slate-900/[0.09] -rotate-18 whitespace-nowrap select-none"
            >
              {safeWatermark}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

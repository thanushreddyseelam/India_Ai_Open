"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import {
  ShieldCheck,
  AlertTriangle,
  Clock,
  Store,
  Wallet,
  Utensils,
  UserCheck,
  Volume2,
  VolumeX,
  HelpCircle,
  ShieldAlert,
} from "lucide-react";

export interface SafetyPassportStamp {
  id: "allergen" | "diet" | "budget" | "restaurant_open" | "delivery_time" | "human_approval";
  label: string;
  status: "passed" | "warning" | "action_required";
  detail: string;
  checkedAt?: string;
}

export interface SafetyPassportData {
  checkedAt?: string;
  summary?: string;
  stamps: SafetyPassportStamp[];
}

const STAMP_ICON: Record<SafetyPassportStamp["id"], React.ComponentType<{ className?: string }>> = {
  allergen: ShieldCheck,
  diet: Utensils,
  budget: Wallet,
  restaurant_open: Store,
  delivery_time: Clock,
  human_approval: UserCheck,
};

export function SafetyPassport({
  passport,
  restaurantName,
  total,
  etaMinutes,
  onReadAloud,
}: {
  passport: SafetyPassportData;
  restaurantName?: string;
  total?: number;
  etaMinutes?: number | null;
  onReadAloud?: (script: string) => void;
}) {
  const [speaking, setSpeaking] = useState(false);

  const buildSpeechScript = () => {
    const intro = restaurantName
      ? `Genie Safety Passport for ${restaurantName}, total ${total ?? 0} rupees${etaMinutes ? `, arriving in about ${etaMinutes} minutes` : ""}.`
      : "Genie Safety Passport.";
    const lines = passport.stamps.map((s) => `${s.label}: ${s.detail}.`);
    return `${intro} ${lines.join(" ")}`;
  };

  const handleReadAloud = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const script = buildSpeechScript();
    if (onReadAloud) {
      onReadAloud(script);
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(script);
    u.lang = "en-IN";
    u.rate = 1.02;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/75 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-lg bg-[var(--success-soft)] border border-[var(--success)]/35 flex items-center justify-center">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--success-text)]" />
          </span>
          <div>
            <p className="font-display text-xs font-extrabold text-[var(--ink)] leading-none">
              Genie Safety Passport
            </p>
            {passport.summary && (
              <p className="text-[10px] text-[var(--ink-muted)] mt-0.5">{passport.summary}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleReadAloud}
          className="btn-secondary px-2.5 py-1.5 min-h-[32px] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          aria-label={speaking ? "Stop reading safety passport" : "Read safety passport aloud"}
        >
          {speaking ? (
            <>
              <VolumeX className="w-3.5 h-3.5 text-[var(--magenta)]" />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Read aloud</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {passport.stamps.map((stamp, idx) => {
          const Icon = STAMP_ICON[stamp.id] ?? ShieldCheck;
          const isPassed = stamp.status === "passed";
          const isAction = stamp.status === "action_required";
          return (
            <motion.div
              key={stamp.id}
              initial={{ opacity: 0, scale: 0.92, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{
                type: "spring",
                stiffness: 420,
                damping: 26,
                delay: idx * 0.055,
              }}
              className={`rounded-xl border px-2.5 py-2 flex items-start gap-2 ${
                isPassed
                  ? "bg-[var(--success-soft)]/55 border-[var(--success)]/30"
                  : isAction
                  ? "bg-[var(--warning-soft)] border-[var(--warning)]/40"
                  : "bg-[var(--danger-soft)] border-[var(--danger)]/40"
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  isPassed
                    ? "bg-[var(--success)]/15 text-[var(--success-text)]"
                    : isAction
                    ? "bg-[var(--warning)]/15 text-[var(--warning-text)]"
                    : "bg-[var(--danger)]/15 text-[var(--danger-text)]"
                }`}
              >
                {isPassed ? (
                  <Icon className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-extrabold text-[var(--ink)]">
                    {stamp.label}
                  </span>
                  <span
                    className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded-full ${
                      isPassed
                        ? "bg-[var(--success)]/20 text-[var(--success-text)]"
                        : isAction
                        ? "bg-[var(--warning)]/20 text-[var(--warning-text)]"
                        : "bg-[var(--danger)]/20 text-[var(--danger-text)]"
                    }`}
                  >
                    {isPassed ? "Verified" : "Check"}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--ink-secondary)] leading-snug mt-0.5">
                  {stamp.detail}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function WhyNotThisDish({
  dishName,
  reasons,
}: {
  dishName: string;
  reasons: string[];
}) {
  const [open, setOpen] = useState(false);
  if (!reasons || reasons.length === 0) return null;

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--danger-text)] hover:underline cursor-pointer"
        aria-expanded={open}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Why not this dish?</span>
      </button>
      {open && (
        <div className="mt-1.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/35 px-3 py-2 text-[11px] text-[var(--danger-text)] space-y-1">
          <p className="font-bold flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            Blocked for your safety: {dishName}
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-[var(--ink-secondary)]">
            {reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

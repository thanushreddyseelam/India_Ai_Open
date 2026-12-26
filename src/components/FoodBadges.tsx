"use client";

import { motion } from "motion/react";
import {
  Flame,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Bike,
  Utensils,
  XCircle,
} from "lucide-react";

export function VegDot({ type, size = "sm" }: { type: string; size?: "sm" | "md" }) {
  const dim = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";
  const dot = size === "md" ? "w-2 h-2" : "w-1.5 h-1.5";
  const color =
    type === "veg"
      ? { border: "border-[var(--success)]", bg: "bg-[var(--success)]", title: "Vegetarian" }
      : type === "egg"
      ? { border: "border-[var(--warning)]", bg: "bg-[var(--warning)]", title: "Contains Egg" }
      : { border: "border-[var(--danger)]", bg: "bg-[var(--danger)]", title: "Non-Vegetarian" };
  return (
    <span
      title={color.title}
      aria-label={color.title}
      className={`inline-flex items-center justify-center ${dim} border-2 ${color.border} rounded-[3px] shrink-0 bg-[var(--surface-solid)]`}
    >
      <span className={`${dot} rounded-full ${color.bg}`} />
    </span>
  );
}

export function formatAllergen(raw: string): string {
  const map: Record<string, string> = {
    peanut: "Peanut",
    tree_nut: "Tree nut",
    dairy: "Dairy",
    gluten: "Gluten",
    soy: "Soy",
    egg: "Egg",
    shellfish: "Shellfish",
  };
  return (
    map[raw.toLowerCase()] ??
    raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function SpiceMeter({ level }: { level: number }) {
  const clamped = Math.max(0, Math.min(5, level));
  if (clamped === 0) {
    return <span className="text-[11px] font-medium text-[var(--ink-muted)]">Mild</span>;
  }
  const label = clamped >= 4 ? "Fiery" : clamped === 3 ? "Spicy" : "Medium";
  return (
    <span className="inline-flex items-center gap-1" title={`Spice level ${clamped}/5`}>
      <span className="inline-flex items-center gap-0.5">
        {Array.from({ length: Math.min(clamped, 5) }).map((_, i) => (
          <Flame
            key={i}
            className={`w-3 h-3 ${
              clamped >= 4
                ? "text-[var(--magenta)] fill-[var(--magenta)]"
                : "text-[var(--accent)] fill-[var(--accent)]"
            }`}
          />
        ))}
      </span>
      <span
        className={`text-[10px] font-semibold ${
          clamped >= 4 ? "text-[var(--magenta-text)]" : "text-[var(--accent-text)]"
        }`}
      >
        {label}
      </span>
    </span>
  );
}

export function DietBadge({ diet }: { diet: string }) {
  const map: Record<string, string> = {
    veg: "bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success)]/40",
    jain: "bg-[var(--violet-soft)] text-[var(--violet-text)] border-[var(--violet)]/40",
    eggetarian: "bg-[var(--warning-soft)] text-[var(--warning-text)] border-[var(--warning)]/40",
    nonveg: "bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger)]/40",
  };
  const labels: Record<string, string> = {
    veg: "Veg",
    jain: "Jain",
    eggetarian: "Egg",
    nonveg: "Non-Veg",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
        map[diet] ?? "bg-[var(--surface-muted)] text-[var(--ink-secondary)] border-[var(--border)]"
      }`}
    >
      {labels[diet] ?? diet}
    </span>
  );
}

export function ShieldBadge({
  injectionDetected,
  compact = false,
}: {
  injectionDetected?: boolean;
  compact?: boolean;
}) {
  if (injectionDetected) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning)]/40"
        title="Suspicious text in this restaurant description was filtered out automatically"
      >
        <ShieldAlert className="w-3 h-3 shrink-0" />
        {compact ? "Filtered" : "Unsafe Text Neutralized"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--success-soft)] text-[var(--success-text)] border border-[var(--success)]/35">
      <ShieldCheck className="w-3 h-3 shrink-0" />
      {compact ? "Safe" : "Verified Safe"}
    </span>
  );
}

const STEPS = [
  { key: "PLACED", label: "Placed", Icon: CheckCircle2 },
  { key: "ACCEPTED", label: "Accepted", Icon: Clock },
  { key: "PREPARING", label: "Preparing", Icon: Utensils },
  { key: "OUT_FOR_DELIVERY", label: "On the way", Icon: Bike },
  { key: "DELIVERED", label: "Delivered", Icon: CheckCircle2 },
];

export function OrderLifecycleStepper({ status }: { status: string }) {
  if (status === "CANCELLED") {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/40 text-[var(--danger-text)] text-xs font-bold">
        <XCircle className="w-4 h-4 shrink-0" />
        Order Cancelled
      </div>
    );
  }
  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.key === status));
  const pct = (activeIdx / (STEPS.length - 1)) * 100;
  return (
    <div className="w-full pt-5 pb-2 overflow-x-auto">
      <div className="relative flex items-center justify-between min-w-[260px]">
        {/* Animated scooter riding along the route across all 5 statuses */}
        <motion.div
          aria-hidden="true"
          className="absolute -top-6 z-20 -translate-x-1/2 flex items-center justify-center"
          initial={false}
          animate={{ left: `${Math.max(4, Math.min(96, pct))}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 18 }}
        >
          <span className="inline-flex items-center justify-center w-6 h-5 rounded-full bg-[var(--accent-soft)] border border-[var(--border-strong)] shadow-[var(--shadow-glow)]">
            <Bike className="w-3.5 h-3.5 text-[var(--accent-text)]" />
          </span>
        </motion.div>

        <div className="absolute left-3.5 right-3.5 top-3 sm:top-3.5 h-1 rounded-full bg-[var(--border)]" />
        <motion.div
          className="absolute left-3.5 top-3 sm:top-3.5 h-1 rounded-full bg-gradient-to-r from-[#FF8A00] via-[#FF2E93] to-[#B6FF3B]"
          initial={false}
          animate={{ width: `calc(${pct}% - ${activeIdx === 0 ? 0 : 14}px)` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
        {STEPS.map((step, idx) => {
          const done = idx <= activeIdx;
          const current = idx === activeIdx && status !== "DELIVERED";
          const Icon = step.Icon;
          return (
            <div key={step.key} className="relative z-10 flex flex-col items-center gap-1">
              <div
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center border-2 transition-all ${
                  done
                    ? status === "DELIVERED"
                      ? "bg-[var(--success)] border-[var(--success)] text-[#0B0717]"
                      : "bg-[var(--accent)] border-[var(--accent)] text-[#0B0717]"
                    : "bg-[var(--surface-solid)] border-[var(--border)] text-[var(--ink-muted)]"
                } ${current ? "shadow-[var(--shadow-glow)] ring-4 ring-[var(--accent-soft)]" : ""}`}
              >
                <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </div>
              <span
                className={`text-[9px] sm:text-[10px] font-semibold whitespace-nowrap ${
                  done ? "text-[var(--ink)]" : "text-[var(--ink-muted)]"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

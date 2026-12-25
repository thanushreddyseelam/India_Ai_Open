"use client";

import { Flame, ShieldAlert, ShieldCheck, CheckCircle2, Clock, Bike, Utensils, XCircle } from "lucide-react";

export function VegDot({ type, size = "sm" }: { type: string; size?: "sm" | "md" }) {
  const dim = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";
  const dot = size === "md" ? "w-2 h-2" : "w-1.5 h-1.5";
  const color =
    type === "veg"
      ? { border: "border-emerald-600", bg: "bg-emerald-600", title: "Vegetarian" }
      : type === "egg"
      ? { border: "border-amber-600", bg: "bg-amber-500", title: "Contains Egg" }
      : { border: "border-rose-600", bg: "bg-rose-600", title: "Non-Vegetarian" };
  return (
    <span
      title={color.title}
      className={`inline-flex items-center justify-center ${dim} border-2 ${color.border} rounded-[3px] shrink-0 bg-white`}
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
  return map[raw.toLowerCase()] ?? raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function SpiceMeter({ level }: { level: number }) {
  const clamped = Math.max(0, Math.min(5, level));
  if (clamped === 0) {
    return <span className="text-[11px] font-medium text-stone-400">Mild</span>;
  }
  const label = clamped >= 4 ? "Fiery" : clamped === 3 ? "Spicy" : "Medium";
  return (
    <span className="inline-flex items-center gap-1" title={`Spice level ${clamped}/5`}>
      <span className="inline-flex items-center gap-0.5">
        {Array.from({ length: Math.min(clamped, 5) }).map((_, i) => (
          <Flame
            key={i}
            className={`w-3 h-3 ${clamped >= 4 ? "text-rose-500 fill-rose-500" : "text-orange-500 fill-orange-400"}`}
          />
        ))}
      </span>
      <span className={`text-[10px] font-semibold ${clamped >= 4 ? "text-rose-600" : "text-orange-700"}`}>
        {label}
      </span>
    </span>
  );
}

export function DietBadge({ diet }: { diet: string }) {
  const map: Record<string, string> = {
    veg: "bg-emerald-50 text-emerald-800 border-emerald-200",
    jain: "bg-teal-50 text-teal-800 border-teal-200",
    eggetarian: "bg-amber-50 text-amber-800 border-amber-200",
    nonveg: "bg-rose-50 text-rose-800 border-rose-200",
  };
  const labels: Record<string, string> = {
    veg: "Veg",
    jain: "Jain",
    eggetarian: "Egg",
    nonveg: "Non-Veg",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${map[diet] ?? "bg-stone-100 text-stone-700 border-stone-200"}`}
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
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
        title="Suspicious prompt-injection directive in restaurant description was stripped by Twiggy Shield"
      >
        <ShieldAlert className="w-3 h-3 text-amber-600" />
        {compact ? "Injection Blocked" : "Prompt Injection Neutralized"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
      <ShieldCheck className="w-3 h-3" />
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
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
        <XCircle className="w-4 h-4 shrink-0" />
        Order Cancelled
      </div>
    );
  }
  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.key === status));
  return (
    <div className="w-full py-2 overflow-x-auto">
      <div className="relative flex items-center justify-between min-w-[260px]">
        <div className="absolute left-3.5 right-3.5 top-3 sm:top-3.5 h-0.5 bg-stone-200 -z-0" />
        <div
          className="absolute left-3.5 top-3 sm:top-3.5 h-0.5 bg-[#FC8019] transition-all duration-500 -z-0"
          style={{ width: `calc(${(activeIdx / (STEPS.length - 1)) * 100}% - 14px)` }}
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
                    ? "bg-[#FC8019] border-[#FC8019] text-white shadow-sm"
                    : "bg-white border-stone-200 text-stone-400"
                } ${current ? "ring-4 ring-orange-100" : ""}`}
              >
                <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </div>
              <span
                className={`text-[9px] sm:text-[10px] font-semibold whitespace-nowrap ${
                  done ? "text-stone-900" : "text-stone-400"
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

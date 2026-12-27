"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, MotionConfig, AnimatePresence, useReducedMotion } from "motion/react";
import { ShieldAlert, Check } from "lucide-react";

interface FlyingItem {
  id: number;
  startX: number;
  startY: number;
  deltaX: number;
  deltaY: number;
  label: string;
}

const FLY_EVENT = "twiggy:fly-to-cart";

export function triggerFlyToCart(sourceEl: HTMLElement | null, label = "🍽️") {
  if (typeof window === "undefined" || !sourceEl) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const target =
    document.getElementById("nav-cart-badge") ||
    document.getElementById("live-cart") ||
    document.querySelector('a[aria-label="Genie Chat"]');
  if (!target) return;
  const s = sourceEl.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const startX = s.left + s.width / 2;
  const startY = s.top + s.height / 2;
  const deltaX = t.left + t.width / 2 - startX;
  const deltaY = t.top + t.height / 2 - startY;
  window.dispatchEvent(
    new CustomEvent(FLY_EVENT, { detail: { startX, startY, deltaX, deltaY, label } })
  );
}

export function MotionRoot({ children }: { children: React.ReactNode }) {
  const [flying, setFlying] = useState<FlyingItem[]>([]);

  useEffect(() => {
    const onFly = (e: Event) => {
      const d = (e as CustomEvent<Omit<FlyingItem, "id">>).detail;
      if (!d) return;
      const id = Date.now() + Math.random();
      setFlying((prev) => [...prev.slice(-4), { id, ...d }]);
      setTimeout(() => {
        setFlying((prev) => prev.filter((item) => item.id !== id));
      }, 650);
    };
    window.addEventListener(FLY_EVENT, onFly);
    return () => window.removeEventListener(FLY_EVENT, onFly);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {children}
      <div className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" aria-hidden="true">
        <AnimatePresence>
          {flying.map((item) => (
            <motion.div
              key={item.id}
              initial={{ x: item.startX - 16, y: item.startY - 16, scale: 1, opacity: 1 }}
              animate={{
                x: [item.startX - 16, item.startX + item.deltaX * 0.45 - 16, item.startX + item.deltaX - 16],
                y: [item.startY - 16, Math.min(item.startY, item.startY + item.deltaY) - 64, item.startY + item.deltaY - 16],
                scale: [1, 1.25, 0.45],
                opacity: [1, 1, 0.1],
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="fixed w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B35] to-[#FFC857] text-[#09090B] shadow-[var(--shadow-glow)] flex items-center justify-center text-sm"
            >
              {item.label}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export function RollingPrice({ value, className = "" }: { value: number; className?: string }) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (prefersReduced || display === value) {
      setDisplay(value);
      return;
    }
    const start = display;
    const diff = value - start;
    const duration = 320;
    const startedAt = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(start + diff * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, prefersReduced]);

  return <span className={className}>₹{display}</span>;
}

export function BudgetProgressRing({
  total,
  budget,
  highValue,
}: {
  total: number;
  budget: number;
  highValue: boolean;
}) {
  const ratio = budget > 0 ? Math.min(1, total / budget) : 0;
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - ratio);
  const stroke = highValue
    ? "var(--danger)"
    : total > budget
    ? "var(--warning)"
    : "var(--success)";

  return (
    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center" aria-hidden="true">
      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44">
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth="4"
        />
        <motion.circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={false}
          animate={{ strokeDashoffset: offset }}
          transition={{ type: "spring", stiffness: 210, damping: 26 }}
        />
      </svg>
      <span className="absolute text-[10px] font-extrabold text-[var(--ink)]">
        {Math.min(999, Math.round((budget > 0 ? total / budget : 0) * 100))}%
      </span>
    </div>
  );
}

export type GenieOrbState = "idle" | "listening" | "thinking";

export function GenieOrb({
  state = "idle",
  size = "md",
  className = "",
}: {
  state?: GenieOrbState;
  size?: "sm" | "md";
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const dim = size === "sm" ? "w-8 h-8" : "w-10 h-10";
  const core = size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5";

  const glowColor =
    state === "listening"
      ? "from-[#FF6B35] via-[#FFC857] to-[#4ADE80]"
      : state === "thinking"
      ? "from-[#FFC857] via-[#FF6B35] to-[#FF9E44]"
      : "from-[#FF6B35] to-[#FFC857]";

  return (
    <div
      className={`relative flex items-center justify-center ${dim} shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Outer ring */}
      <motion.span
        className={`absolute inset-0 rounded-full bg-gradient-to-tr ${glowColor} blur-[5px]`}
        animate={
          prefersReduced
            ? { opacity: state === "idle" ? 0.35 : 0.65 }
            : state === "listening"
            ? { scale: [0.95, 1.38, 0.95], opacity: [0.45, 0.85, 0.45] }
            : state === "thinking"
            ? { scale: [0.9, 1.25, 0.9], rotate: [0, 180, 360], opacity: [0.4, 0.8, 0.4] }
            : { scale: [0.96, 1.1, 0.96], opacity: [0.28, 0.48, 0.28] }
        }
        transition={
          state === "thinking"
            ? { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
            : state === "listening"
            ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" }
            : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
        }
      />
      {/* Glass shell */}
      <span className="relative flex items-center justify-center w-full h-full rounded-full bg-[#151515] border border-[#FFC857]/35 shadow-[0_0_20px_rgba(255,107,53,0.28)]">
        <motion.span
          className={`${core} rounded-full bg-gradient-to-br ${glowColor}`}
          animate={
            prefersReduced
              ? undefined
              : state === "listening"
              ? { scale: [1, 1.35, 1] }
              : state === "thinking"
              ? { scale: [0.85, 1.2, 0.85] }
              : { scale: [1, 1.08, 1] }
          }
          transition={{ duration: state === "idle" ? 2.6 : 0.9, repeat: Infinity, ease: "easeInOut" }}
        />
      </span>
    </div>
  );
}

export function GenieThinkingOrb() {
  return (
    <div className="relative flex items-center justify-center w-6 h-6 shrink-0" aria-hidden="true">
      <motion.span
        className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#FF6B35] via-[#FF914D] to-[#FFC857] opacity-65 blur-[2px]"
        animate={{ scale: [0.9, 1.35, 0.9], opacity: [0.45, 0.9, 0.45] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
      />
      <span className="relative w-3 h-3 rounded-full bg-[#FFC857]" />
    </div>
  );
}

export function MagneticButton({
  children,
  className = "",
  strength = 0.22,
  disabled = false,
}: {
  children: React.ReactNode;
  className?: string;
  strength?: number;
  disabled?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [canMagnet, setCanMagnet] = useState(false);

  useEffect(() => {
    setCanMagnet(
      Boolean(window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) && !prefersReduced
    );
  }, [prefersReduced]);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canMagnet || disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    setOffset({
      x: Math.max(-10, Math.min(10, dx)),
      y: Math.max(-8, Math.min(8, dy)),
    });
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={() => setOffset({ x: 0, y: 0 })}
      animate={canMagnet ? offset : undefined}
      transition={{ type: "spring", stiffness: 280, damping: 20, mass: 0.5 }}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function MicWaveform({ active }: { active: boolean }) {
  if (!active) return null;
  const bars = [0.45, 0.9, 0.6, 1, 0.5];
  return (
    <div className="flex items-center gap-0.5 h-4 px-1" aria-hidden="true">
      {bars.map((h, i) => (
        <motion.span
          key={i}
          className="w-0.5 rounded-full bg-white"
          animate={{ scaleY: [0.35, h, 0.35] }}
          transition={{
            duration: 0.65,
            repeat: Infinity,
            delay: i * 0.08,
            ease: "easeInOut",
          }}
          style={{ height: "14px", transformOrigin: "center" }}
        />
      ))}
    </div>
  );
}

export function SafetyShieldPulse({ reason }: { reason: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 360, damping: 24 }}
      role="alert"
      className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/45 text-xs text-[var(--danger-text)] font-semibold"
    >
      <span className="w-7 h-7 rounded-full bg-[var(--danger)]/20 border border-[var(--danger)]/50 flex items-center justify-center shrink-0 animate-shield-glow">
        <ShieldAlert className="w-4 h-4 text-[var(--danger)]" />
      </span>
      <span className="leading-snug pt-0.5">{reason}</span>
    </motion.div>
  );
}

const CONFETTI_COLORS = ["#FF6B35", "#FFC857", "#FF914D", "#4ADE80", "#F5F1EA"];

export function OrderConfetti({ fire }: { fire: boolean }) {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(fire);

  useEffect(() => {
    if (!fire || prefersReduced) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 1800);
    return () => clearTimeout(t);
  }, [fire, prefersReduced]);

  if (!visible || prefersReduced) return null;

  const isLowPower =
    typeof navigator !== "undefined" &&
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency <= 4;
  const count = isLowPower ? 8 : 16;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden z-20" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => {
        const angle = (i / count) * 160 - 80;
        const dx = Math.sin((angle * Math.PI) / 180) * (90 + (i % 3) * 38);
        const dy = 20 + (i % 4) * 20;
        return (
          <motion.span
            key={i}
            initial={{ x: "50%", y: 12, scale: 0.4, opacity: 1, rotate: 0 }}
            animate={{
              x: `calc(50% + ${dx}px)`,
              y: dy + 42,
              scale: [0.4, 1.15, 0.85],
              opacity: [1, 1, 0],
              rotate: (i % 2 === 0 ? 1 : -1) * (120 + i * 22),
            }}
            transition={{ duration: 1.25 + (i % 3) * 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length] }}
            className="absolute top-0 left-0 w-2 h-2 rounded-[3px]"
          />
        );
      })}
    </div>
  );
}

export function StampedReceiptBadge({ label = "CONFIRMED" }: { label?: string }) {
  return (
    <motion.span
      initial={{ scale: 1.85, rotate: -18, opacity: 0 }}
      animate={{ scale: 1, rotate: -8, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border-2 border-[var(--success)] text-[var(--success-text)] bg-[var(--success-soft)] text-[10px] font-black tracking-widest uppercase"
    >
      <Check className="w-3 h-3" />
      {label}
    </motion.span>
  );
}

export function SuccessTick({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <motion.span
      initial={{ scale: 0, rotate: -25 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 16 }}
      className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--success)] text-[#09090B] shrink-0"
    >
      <Check className="w-3.5 h-3.5 stroke-[3]" />
    </motion.span>
  );
}

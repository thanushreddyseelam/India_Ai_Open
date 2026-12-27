"use client";

import React, { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "motion/react";

const PROMPTS = [
  "I have ₹200 — show veg options",
  "Spicy vegetarian food",
  "Combo for two under ₹500",
  "Jain lunch without gluten or nuts",
  "Sweet midnight dessert under ₹150",
];

const FLOATING_FOODS = [
  { emoji: "🥗", x: "8%", y: "14%", depth: 16 },
  { emoji: "🍲", x: "84%", y: "18%", depth: 22 },
  { emoji: "🥟", x: "14%", y: "74%", depth: 14 },
  { emoji: "🍨", x: "86%", y: "70%", depth: 18 },
];

export function HeroLampStage() {
  const prefersReduced = useReducedMotion();
  const [promptIdx, setPromptIdx] = useState(0);
  const [typed, setTyped] = useState(PROMPTS[0]);
  const [enableParallax, setEnableParallax] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 120, damping: 20 });
  const springY = useSpring(mouseY, { stiffness: 120, damping: 20 });

  useEffect(() => {
    const finePointer = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    const isStrong =
      typeof navigator.hardwareConcurrency !== "number" || navigator.hardwareConcurrency > 2;
    setEnableParallax(Boolean(finePointer && isStrong && !prefersReduced));
  }, [prefersReduced]);

  useEffect(() => {
    if (prefersReduced) {
      setTyped(PROMPTS[0]);
      return;
    }
    const target = PROMPTS[promptIdx];
    let charIdx = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;

    const step = () => {
      if (!deleting) {
        charIdx++;
        setTyped(target.slice(0, charIdx));
        if (charIdx >= target.length) {
          deleting = true;
          timer = setTimeout(step, 1700);
          return;
        }
        timer = setTimeout(step, 46);
      } else {
        charIdx--;
        setTyped(target.slice(0, Math.max(0, charIdx)));
        if (charIdx <= 0) {
          setPromptIdx((i) => (i + 1) % PROMPTS.length);
          return;
        }
        timer = setTimeout(step, 24);
      }
    };

    timer = setTimeout(step, 250);
    return () => clearTimeout(timer);
  }, [promptIdx, prefersReduced]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!enableParallax) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(nx);
    mouseY.set(ny);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        mouseX.set(0);
        mouseY.set(0);
      }}
      className="relative rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4 sm:p-5 flex items-center gap-4 overflow-hidden"
    >
      {/* Floating food icons with subtle desktop parallax */}
      {enableParallax &&
        FLOATING_FOODS.map((f, i) => (
          <ParallaxFood
            key={f.emoji}
            emoji={f.emoji}
            x={f.x}
            y={f.y}
            depth={f.depth}
            delay={i * 0.45}
            springX={springX}
            springY={springY}
          />
        ))}

      {/* Genie lamp with drifting smoke */}
      <div className="relative w-16 h-16 shrink-0 flex items-end justify-center" aria-hidden="true">
        {!prefersReduced && (
          <>
            <span
              className="animate-smoke absolute bottom-10 left-7 w-4 h-4 rounded-full bg-[#F5F1EA]/40 blur-[3px]"
              style={{ ["--drift-x" as string]: "10px", animationDelay: "0s" }}
            />
            <span
              className="animate-smoke absolute bottom-11 left-6 w-5 h-5 rounded-full bg-[#FFC857]/35 blur-[4px]"
              style={{ ["--drift-x" as string]: "-10px", animationDelay: "1.2s" }}
            />
            <span
              className="animate-smoke absolute bottom-10 left-8 w-3.5 h-3.5 rounded-full bg-[#FF6B35]/45 blur-[3px]"
              style={{ ["--drift-x" as string]: "16px", animationDelay: "2.3s" }}
            />
          </>
        )}
        <svg viewBox="0 0 64 48" className="w-16 h-12 drop-shadow-[0_6px_16px_rgba(255,107,53,0.4)]">
          <defs>
            <linearGradient id="genieLampGrad" x1="10" y1="10" x2="56" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFC857" />
              <stop offset="55%" stopColor="#FF914D" />
              <stop offset="100%" stopColor="#FF6B35" />
            </linearGradient>
          </defs>
          <path d="M32 6c2 4 4.5 5 4.5 7.5 0 2.2-2 4-4.5 4s-4.5-1.8-4.5-4C27.5 11 30 10 32 6Z" fill="#4ADE80" />
          <path d="M14 29c0-6 7-11 18-11s18 5 18 11c0 5.5-7 10-18 10s-18-4.5-18-10Z" fill="url(#genieLampGrad)" />
          <path d="M49 26c4-2 8-4.5 10.5-8-.5 6.5-4 11-11.5 12" stroke="#FF6B35" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <path d="M15 28c-4.5-2-8 0-8 3.5 0 3 4.5 4 8.5 2" stroke="#FFC857" strokeWidth="3" strokeLinecap="round" fill="none" />
          <rect x="22" y="39" width="20" height="4.5" rx="2.25" fill="#FF6B35" />
        </svg>
      </div>

      {/* Typewriter prompt pill */}
      <div className="relative z-10 min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold)]">
          Just ask Genie
        </p>
        <p className="font-display text-sm sm:text-base font-extrabold text-[var(--ink)] truncate mt-0.5 min-h-[1.5rem]">
          “{typed}
          {!prefersReduced && (
            <motion.span
              animate={{ opacity: [1, 0, 1] }}
              transition={{ duration: 0.9, repeat: Infinity }}
              className="inline-block w-0.5 h-4 bg-[var(--accent)] align-middle ml-0.5"
            />
          )}
          ”
        </p>
      </div>
    </div>
  );
}

function ParallaxFood({
  emoji,
  x,
  y,
  depth,
  delay,
  springX,
  springY,
}: {
  emoji: string;
  x: string;
  y: string;
  depth: number;
  delay: number;
  springX: ReturnType<typeof useSpring>;
  springY: ReturnType<typeof useSpring>;
}) {
  const [offset, setOffset] = useState({ dx: 0, dy: 0 });
  useEffect(() => {
    const ux = springX.on("change", (v) => setOffset((o) => ({ ...o, dx: v * depth })));
    const uy = springY.on("change", (v) => setOffset((o) => ({ ...o, dy: v * depth })));
    return () => {
      ux();
      uy();
    };
  }, [springX, springY, depth]);

  return (
    <motion.span
      aria-hidden="true"
      style={{ left: x, top: y, x: offset.dx, y: offset.dy }}
      animate={{ rotate: [-5, 5, -5] }}
      transition={{ duration: 4.5, repeat: Infinity, delay, ease: "easeInOut" }}
      className="pointer-events-none absolute text-base opacity-35 select-none"
    >
      {emoji}
    </motion.span>
  );
}

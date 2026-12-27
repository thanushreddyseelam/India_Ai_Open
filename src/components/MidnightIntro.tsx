"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { GenieLogo } from "./GenieLogo";

const INTRO_KEY = "twiggy-intro-seen";

const PARTICLE_OFFSETS = [
  { x: -110, y: -70, size: 7, delay: 0.02 },
  { x: 105, y: -80, size: 6, delay: 0.05 },
  { x: -135, y: 18, size: 8, delay: 0.04 },
  { x: 130, y: 24, size: 6, delay: 0.06 },
  { x: -75, y: 88, size: 7, delay: 0.03 },
  { x: 84, y: 78, size: 7, delay: 0.05 },
  { x: 0, y: -115, size: 8, delay: 0.01 },
  { x: -50, y: -95, size: 5, delay: 0.07 },
  { x: 55, y: -95, size: 5, delay: 0.08 },
  { x: -95, y: 55, size: 6, delay: 0.04 },
  { x: 96, y: 52, size: 6, delay: 0.06 },
  { x: 0, y: 105, size: 6, delay: 0.03 },
];

export function MidnightIntro() {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (prefersReduced) return;
    try {
      if (localStorage.getItem(INTRO_KEY)) return;
      setVisible(true);
      const timer = setTimeout(() => {
        try {
          localStorage.setItem(INTRO_KEY, "1");
        } catch {}
        setVisible(false);
      }, 1750);
      return () => clearTimeout(timer);
    } catch {}
  }, [prefersReduced]);

  const dismiss = () => {
    try {
      localStorage.setItem(INTRO_KEY, "1");
    } catch {}
    setVisible(false);
  };

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-label="Twiggy Genie welcome intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
          onClick={dismiss}
          className="fixed inset-0 z-[120] bg-[#09090B] flex flex-col items-center justify-center px-6 select-none"
        >
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className="absolute w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(255,107,53,0.22)_0%,rgba(255,200,87,0.08)_45%,transparent_72%)] blur-xl"
          />

          {/* Converging orange/gold particles into SVG logo */}
          <div className="relative flex items-center justify-center w-24 h-24">
            {PARTICLE_OFFSETS.map((p, idx) => (
              <motion.span
                key={idx}
                aria-hidden="true"
                initial={{ x: p.x, y: p.y, opacity: 0, scale: 0.4 }}
                animate={{ x: 0, y: 0, opacity: [0, 1, 0.9, 0], scale: [0.5, 1.2, 0.4] }}
                transition={{
                  duration: 0.85,
                  delay: p.delay,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ width: p.size, height: p.size }}
                className={`absolute rounded-full ${
                  idx % 3 === 0 ? "bg-[#FFC857]" : "bg-[#FF6B35]"
                } shadow-[0_0_12px_rgba(255,107,53,0.8)]`}
              />
            ))}

            <motion.div
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.45, type: "spring", stiffness: 320, damping: 22 }}
              className="w-20 h-20 rounded-3xl bg-[#151515] border border-[#FF6B35]/35 flex items-center justify-center shadow-[0_0_36px_-6px_rgba(255,107,53,0.5)]"
            >
              <GenieLogo variant="icon" size={52} />
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.72, duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 text-center space-y-1.5"
          >
            <p className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#F5F1EA]">
              Twiggy <span className="text-[#FF6B35]">Genie</span>
            </p>
            <p className="text-xs sm:text-sm font-medium tracking-wide text-[#FFC857]">
              Midnight Cravings. Infinite Possibilities.
            </p>
          </motion.div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismiss();
            }}
            className="mt-8 px-4 py-2 min-h-[40px] rounded-full border border-white/15 bg-[#151515] text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F1EA] hover:border-[#FF6B35]/50 transition-colors cursor-pointer"
          >
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

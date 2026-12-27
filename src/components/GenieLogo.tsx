"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";

export type GenieLogoVariant = "full" | "icon" | "mono";

export function GenieLogo({
  variant = "full",
  size = 36,
  animate = true,
  className = "",
}: {
  variant?: GenieLogoVariant;
  size?: number;
  animate?: boolean;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animate && !prefersReduced;
  const gradId = React.useId().replace(/:/g, "");

  const isMono = variant === "mono";

  const iconSvg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id={`${gradId}-lamp`} x1="10" y1="48" x2="54" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF8A00" />
          <stop offset="55%" stopColor="#FF2E93" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient id={`${gradId}-smoke`} x1="28" y1="34" x2="42" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF8A00" />
          <stop offset="50%" stopColor="#FF2E93" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>

      {/* Smoke curling up into a 3-prong fork ending with a safety checkmark */}
      <motion.path
        d="M44 33 C47 26, 39 23, 35 19 C32 16, 32 13, 32 9"
        stroke={isMono ? "currentColor" : `url(#${gradId}-smoke)`}
        strokeWidth="3.2"
        strokeLinecap="round"
        initial={shouldAnimate ? { pathLength: 0, opacity: 0.2 } : false}
        animate={shouldAnimate ? { pathLength: 1, opacity: 1 } : undefined}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      />
      {/* Fork tines */}
      <motion.path
        d="M27 12 L27 7 M32 10 L32 5.5 M37 12 L37 7 M27 12 Q32 15.5 37 12"
        stroke={isMono ? "currentColor" : `url(#${gradId}-smoke)`}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldAnimate ? { opacity: 0, y: 3 } : false}
        animate={shouldAnimate ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.45, delay: 0.55 }}
      />
      {/* Small safety check mark beside the fork tip */}
      <motion.path
        d="M42 12.5 L45.5 16 L52 8.5"
        stroke={isMono ? "currentColor" : "#B6FF3B"}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldAnimate ? { pathLength: 0, opacity: 0 } : false}
        animate={shouldAnimate ? { pathLength: 1, opacity: 1 } : undefined}
        transition={{ duration: 0.4, delay: 0.78 }}
      />

      {/* Brass genie lamp body */}
      <path
        d="M18 41 C18 34.5, 24.5 31, 33 31 C40.5 31, 46 34.5, 47.5 39.5 C51.5 39.5, 54.5 37, 56 34 C55 41.5, 50.5 46, 43 46.5 L24 46.5 C20 46.5, 18 44, 18 41 Z"
        fill={isMono ? "currentColor" : `url(#${gradId}-lamp)`}
      />
      {/* Lamp handle */}
      <path
        d="M18.5 38.5 C13.5 36.5, 10 38.5, 10.5 42 C11 45, 15 45.5, 19.5 43.5"
        stroke={isMono ? "currentColor" : "#FF8A00"}
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Lamp lid finial */}
      <path
        d="M29 31 C29 28.5, 35 28.5, 35 31"
        stroke={isMono ? "currentColor" : "#FF8A00"}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Lamp pedestal */}
      <rect
        x="24"
        y="48"
        width="18"
        height="4.5"
        rx="2.25"
        fill={isMono ? "currentColor" : "#FF8A00"}
      />
    </svg>
  );

  if (variant === "icon" || variant === "mono") {
    return <span className={`inline-flex items-center justify-center ${className}`}>{iconSvg}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="w-9 h-9 rounded-xl bg-[#130B26] border border-[#7C3AED]/45 flex items-center justify-center shadow-[var(--shadow-glow)] shrink-0">
        {iconSvg}
      </span>
      <span className="leading-tight">
        <span className="font-display font-extrabold text-[16px] sm:text-[18px] tracking-tight text-[var(--ink)] block">
          Twiggy <span className="text-[var(--accent-text)]">Genie</span>
        </span>
        <span className="text-[11px] text-[var(--ink-muted)] hidden xl:block whitespace-nowrap">
          Safe Food Ordering · 6 Cities
        </span>
      </span>
    </span>
  );
}

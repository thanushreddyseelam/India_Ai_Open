"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "dark" | "light";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "light" ? "light" : "dark");
  }, []);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("twiggy-theme", next);
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={theme === "dark" ? "Light theme" : "Midnight theme"}
      className="btn-secondary min-w-[44px] min-h-[44px] p-2 flex items-center justify-center cursor-pointer shrink-0"
    >
      {mounted && theme === "light" ? (
        <Moon className="w-4 h-4 text-[var(--violet-text)]" />
      ) : (
        <Sun className="w-4 h-4 text-[var(--accent-text)]" />
      )}
    </button>
  );
}

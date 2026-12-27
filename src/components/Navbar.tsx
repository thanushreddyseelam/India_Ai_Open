"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  Sparkles,
  Store,
  Package,
  ShieldCheck,
  User,
  ShoppingBag,
  LogOut,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { DietBadge } from "./FoodBadges";
import { ThemeToggle } from "./ThemeToggle";

export function Navbar() {
  const pathname = usePathname();
  const { user, cart, logout } = useApp();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navItems = [
    { href: "/", label: "Genie Chat", shortLabel: "Genie", icon: Sparkles },
    { href: "/restaurants", label: "Restaurants", shortLabel: "Explore", icon: Store },
    { href: "/orders", label: "Orders", shortLabel: "Orders", icon: Package },
    { href: "/profile", label: "Profile & MCP", shortLabel: "MCP", icon: ShieldCheck },
  ];

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-all duration-200 ${
          scrolled
            ? "glass-header shadow-[0_8px_28px_-12px_rgba(0,0,0,0.45)]"
            : "border-b border-transparent bg-[var(--header-bg)]/60 backdrop-blur-sm"
        }`}
      >
        <div className="max-w-[1600px] mx-auto px-2.5 sm:px-5 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-3 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 btn-tactile rounded-xl min-h-[44px]"
            aria-label="Twiggy Genie home"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#FF8A00] via-[#FF2E93] to-[#7C3AED] flex items-center justify-center shadow-[var(--shadow-glow)] shrink-0">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-[#0B0717]" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1 whitespace-nowrap">
                <span className="font-display font-extrabold text-[15px] sm:text-[18px] tracking-tight text-[var(--ink)]">
                  Twiggy <span className="text-[var(--accent-text)]">Genie</span>
                </span>
                <span className="hidden min-[380px]:inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--violet-soft)] border border-[var(--border)] text-[var(--violet-text)] text-[9px] sm:text-[10px] font-bold tracking-wide">
                  MCP
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] hidden xl:block whitespace-nowrap">
                Midnight Food Bazaar · 6 Indian cities
              </p>
            </div>
          </Link>

          <nav
            className="hidden sm:flex items-center gap-1 min-w-0"
            aria-label="Main navigation"
          >
            {navItems.map(({ href, label, shortLabel, icon: Icon }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                  title={label}
                  className={`relative flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? "text-[var(--accent-text)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-[var(--accent-soft)] border border-[var(--border-strong)] -z-10"
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="lg:hidden">{shortLabel}</span>
                  <span className="hidden lg:inline">{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle />

            {user ? (
              <>
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] whitespace-nowrap">
                  <DietBadge diet={user.diet} />
                  {user.allergens.length > 0 && (
                    <span className="text-[11px] font-semibold text-[var(--danger-text)] capitalize">
                      No {user.allergens.map((a) => a.replace("_", " ")).join(", ")}
                    </span>
                  )}
                  <span className="text-[11px] text-[var(--ink-muted)]">· {user.city}</span>
                </div>

                {cart && cart.itemCount > 0 && (
                  <motion.div
                    key={cart.itemCount}
                    initial={{ scale: 0.85 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 520, damping: 18 }}
                  >
                    <Link
                      id="nav-cart-badge"
                      href="/#live-cart"
                      aria-label={`Cart: ${cart.itemCount} items, ₹${cart.total}`}
                      className="btn-primary flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[44px] min-w-[44px] justify-center text-xs whitespace-nowrap shrink-0"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>{cart.itemCount}</span>
                      <span className="hidden sm:inline opacity-80">· ₹{cart.total}</span>
                    </Link>
                  </motion.div>
                )}

                <Link
                  href="/profile"
                  aria-label="Account profile"
                  className="btn-secondary hidden md:flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <User className="w-3.5 h-3.5 shrink-0 text-[var(--violet-text)]" />
                  {user.name.split(" ")[0]}
                </Link>

                <button
                  type="button"
                  onClick={() => void logout()}
                  title="Sign out"
                  aria-label="Sign out"
                  className="btn-secondary min-w-[44px] min-h-[44px] p-2 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--danger-text)] cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                className="btn-primary px-3 sm:px-4 py-2 min-h-[44px] flex items-center text-xs sm:text-sm whitespace-nowrap shrink-0"
              >
                <span className="sm:hidden">Sign in</span>
                <span className="hidden sm:inline">Sign in / Try Demo</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Dock (< 640px) with sliding active bar */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 glass-header border-t border-b-0 border-[var(--border)] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-4 gap-1">
          {navItems.map(({ href, label, shortLabel, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1.5 rounded-xl text-[10px] font-bold transition-colors ${
                  active ? "text-[var(--accent-text)]" : "text-[var(--ink-muted)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-active-bg"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-[var(--accent-soft)] -z-10"
                  />
                )}
                <Icon className="w-[18px] h-[18px]" />
                <span>{shortLabel}</span>
                {active && (
                  <motion.span
                    layoutId="mobile-nav-active-bar"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute -top-1.5 w-7 h-0.5 rounded-full bg-[var(--accent)] shadow-[var(--shadow-glow)]"
                  />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

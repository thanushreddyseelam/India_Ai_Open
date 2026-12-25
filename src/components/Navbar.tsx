"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

export function Navbar() {
  const pathname = usePathname();
  const { user, cart, logout } = useApp();

  const navItems = [
    { href: "/", label: "Genie Chat", shortLabel: "Genie", icon: Sparkles },
    { href: "/restaurants", label: "Restaurants", shortLabel: "Explore", icon: Store },
    { href: "/orders", label: "Orders", shortLabel: "Orders", icon: Package },
    { href: "/profile", label: "Profile & MCP", shortLabel: "MCP", icon: ShieldCheck },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E7E2DA]/90 bg-white/88 backdrop-blur-lg">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 btn-tactile"
            aria-label="Twiggy Genie home"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#FC8019] to-[#E05E00] flex items-center justify-center shadow-sm shadow-orange-200/80 shrink-0">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-extrabold text-[15px] sm:text-[17px] tracking-tight text-stone-900">
                  Twiggy <span className="text-[#FC8019]">Genie</span>
                </span>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-stone-900 text-white text-[9px] sm:text-[10px] font-bold tracking-wide">
                  MCP
                </span>
              </div>
              <p className="text-[11px] text-stone-500 hidden xl:block whitespace-nowrap">
                Safe AI ordering across 6 Indian cities
              </p>
            </div>
          </Link>

          {/* Desktop / Tablet inline navigation (hidden on phones — replaced by thumb-friendly bottom dock!) */}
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
                  title={label}
                  className={`btn-tactile flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#FFF2E6] text-[#D46205] shadow-[inset_0_0_0_1px_rgba(252,128,25,0.22)]"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="lg:hidden">{shortLabel}</span>
                  <span className="hidden lg:inline">{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {user ? (
              <>
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 whitespace-nowrap">
                  <DietBadge diet={user.diet} />
                  {user.allergens.length > 0 && (
                    <span className="text-[11px] font-semibold text-rose-700 capitalize">
                      No {user.allergens.map((a) => a.replace("_", " ")).join(", ")}
                    </span>
                  )}
                  <span className="text-[11px] text-stone-500">· {user.city}</span>
                </div>

                {cart && cart.itemCount > 0 && (
                  <Link
                    href="/#live-cart"
                    aria-label={`Cart: ${cart.itemCount} items, ₹${cart.total}`}
                    className="btn-tactile flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-[#FC8019] shrink-0" />
                    <span>{cart.itemCount}</span>
                    <span className="text-stone-300">· ₹{cart.total}</span>
                  </Link>
                )}

                <Link
                  href="/profile"
                  aria-label="Account profile"
                  className="btn-tactile hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0"
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  {user.name.split(" ")[0]}
                </Link>

                <button
                  onClick={() => void logout()}
                  title="Sign out"
                  aria-label="Sign out"
                  className="btn-tactile p-2 rounded-xl text-stone-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                className="btn-shimmer px-3.5 sm:px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap shrink-0"
              >
                <span className="sm:hidden">Sign in</span>
                <span className="hidden sm:inline">Sign in / Try Demo</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Native-app-style Mobile Bottom Navigation Dock (< 640px) */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#E7E2DA] bg-white/95 backdrop-blur-lg px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(28,25,23,0.06)]"
      >
        <div className="grid grid-cols-4 gap-1">
          {navItems.map(({ href, label, shortLabel, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                className={`btn-tactile relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-bold transition-colors ${
                  active ? "text-[#D46205] bg-[#FFF2E6]" : "text-stone-500"
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${active ? "scale-110" : ""} transition-transform`} />
                <span>{shortLabel}</span>
                {active && (
                  <span className="absolute -top-1.5 w-6 h-0.5 rounded-full bg-[#FC8019]" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

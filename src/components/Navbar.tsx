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
    { href: "/", label: "Genie Chat", icon: Sparkles },
    { href: "/restaurants", label: "Restaurants", icon: Store },
    { href: "/orders", label: "Orders", icon: Package },
    { href: "/profile", label: "Profile & MCP", icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E7E2DA] bg-white/90 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FC8019] to-[#E05E00] flex items-center justify-center shadow-sm shadow-orange-200">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-[17px] tracking-tight text-stone-900">
                Twiggy <span className="text-[#FC8019]">Genie</span>
              </span>
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-stone-900 text-white text-[10px] font-bold tracking-wide">
                MCP
              </span>
            </div>
            <p className="text-[11px] text-stone-500 hidden sm:block">
              Safe AI ordering across 6 Indian cities
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-all ${
                  active
                    ? "bg-[#FFF2E6] text-[#D46205]"
                    : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden md:inline">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <>
              <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200">
                <DietBadge diet={user.diet} />
                {user.allergens.length > 0 && (
                  <span className="text-[11px] font-semibold text-rose-700">
                    No {user.allergens.join(", ")}
                  </span>
                )}
                <span className="text-[11px] text-stone-500">· {user.city}</span>
              </div>

              {cart && cart.itemCount > 0 && (
                <Link
                  href="/"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-bold"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#FC8019]" />
                  <span>{cart.itemCount}</span>
                  <span className="hidden sm:inline text-stone-300">· ₹{cart.total}</span>
                </Link>
              )}

              <Link
                href="/profile"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <User className="w-3.5 h-3.5" />
                {user.name.split(" ")[0]}
              </Link>

              <button
                onClick={() => void logout()}
                title="Sign out"
                className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="px-4 py-2 rounded-xl bg-[#FC8019] hover:bg-[#E06A08] text-white text-sm font-bold shadow-sm transition-colors"
            >
              Sign in / Try Demo
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

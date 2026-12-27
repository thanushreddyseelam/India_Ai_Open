"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Sparkles, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { DietBadge } from "@/components/FoodBadges";
import { CITIES, DEMO_PERSONAS, KNOWN_ALLERGENS } from "@/lib/constants";

export default function AuthPage() {
  const router = useRouter();
  const { refreshAuth } = useApp();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [budget, setBudget] = useState(500);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "login"
          ? { email, password }
          : {
              email,
              password,
              name,
              diet,
              allergens,
              city,
              address: address.trim() || undefined,
              budget: Number(budget) || 500,
            };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      await refreshAuth();
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (p: (typeof DEMO_PERSONAS)[number]) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: p.email }),
      });
      if (!res.ok) throw new Error("Demo login failed");
      await refreshAuth();
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 w-full grid md:grid-cols-12 gap-8 items-start">
      <div className="md:col-span-7 glass-card rounded-[var(--radius-xl)] p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[var(--ink)]">
              {mode === "login" ? "Welcome back" : "Create your profile"}
            </h1>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Your diet, allergen &amp; budget rules follow you everywhere.
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-[var(--accent-text)]" />
          </div>
        </div>

        <div className="relative flex p-1 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
          {(["login", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`relative z-10 flex-1 py-2.5 min-h-[42px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === m
                  ? "text-[#09090B]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              }`}
            >
              {mode === m && (
                <motion.span
                  layoutId="auth-mode-tab"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#FF6B35] to-[#FFC857] shadow-[var(--shadow-glow)] -z-10"
                />
              )}
              {m === "login" ? "Sign in" : "Sign up"}
            </button>
          ))}
        </div>

        {error && (
          <div className="text-xs font-semibold text-[var(--danger-text)] bg-[var(--danger-soft)] border border-[var(--danger)]/40 rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                Full name
              </label>
              <input
                id="auth-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Sharma"
                className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
              Email
            </label>
            <input
              id="auth-email"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
              Password
            </label>
            <input
              id="auth-password"
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
            />
          </div>

          {mode === "signup" && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-city" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                    City
                  </label>
                  <select
                    id="auth-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
                  >
                    {Object.values(CITIES).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="auth-budget" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                    Default budget (₹)
                  </label>
                  <input
                    id="auth-budget"
                    type="number"
                    min={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-address" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                  Delivery address (optional)
                </label>
                <input
                  id="auth-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Defaults to city centre"
                  className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
                />
              </div>

              <div>
                <p className="block text-xs font-bold text-[var(--ink-secondary)] mb-1.5">Diet</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["veg", "jain", "eggetarian", "nonveg"] as const).map((d) => (
                    <button
                      type="button"
                      key={d}
                      onClick={() => setDiet(d)}
                      aria-pressed={diet === d}
                      className={`py-2.5 min-h-[42px] rounded-xl border text-xs font-bold capitalize transition-all cursor-pointer ${
                        diet === d
                          ? "bg-[var(--accent-soft)] border-[var(--border-strong)] text-[var(--accent-text)]"
                          : "bg-[var(--surface-solid)] border-[var(--border)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      {d === "eggetarian" ? "Egg" : d === "nonveg" ? "Non-veg" : d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="block text-xs font-bold text-[var(--ink-secondary)] mb-1.5">
                  Allergens to block
                </p>
                <div className="flex flex-wrap gap-2">
                  {KNOWN_ALLERGENS.map((a) => {
                    const active = allergens.includes(a);
                    return (
                      <motion.button
                        type="button"
                        key={a}
                        whileTap={{ scale: 0.92 }}
                        whileHover={{ scale: 1.04 }}
                        aria-pressed={active}
                        onClick={() => toggleAllergen(a)}
                        className={`px-3 py-2 min-h-[38px] rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--danger-soft)] border-[var(--danger)]/45 text-[var(--danger-text)]"
                            : "bg-[var(--surface-solid)] border-[var(--border)] text-[var(--ink-secondary)]"
                        }`}
                      >
                        {active ? `✕ ${a.replace("_", " ")}` : a.replace("_", " ")}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary w-full py-3 min-h-[46px] text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {mode === "login" ? "Sign in" : "Create account"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      <div className="md:col-span-5 space-y-4">
        <div className="glass-card rounded-[var(--radius-xl)] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--success-text)]" />
            <h2 className="font-display text-sm font-extrabold text-[var(--ink)]">
              1-Click Demo Accounts
            </h2>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Creates an isolated demo session for each persona.
          </p>
          <div className="space-y-2.5">
            {DEMO_PERSONAS.map((p) => (
              <button
                key={p.email}
                type="button"
                disabled={busy}
                onClick={() => void handleDemo(p)}
                className="btn-secondary w-full text-left p-3.5 min-h-[54px] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink)]">{p.name}</span>
                  <DietBadge diet={p.diet} />
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  {p.city} · Budget ₹{p.budget} · No {p.allergens.join(", ")}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

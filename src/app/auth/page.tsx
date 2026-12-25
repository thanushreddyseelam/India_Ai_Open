"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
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
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: p.email, password: p.password }),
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
      <div className="md:col-span-7 bg-white rounded-3xl border border-[#E7E2DA] p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-stone-900">
              {mode === "login" ? "Welcome back" : "Create your Twiggy profile"}
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              Your diet, allergen & budget guardrails follow you on Web and MCP.
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF2E6] flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-[#FC8019]" />
          </div>
        </div>

        <div className="flex p-1 rounded-xl bg-stone-100 border border-stone-200">
          {(["login", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mode === m ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"
              }`}
            >
              {m === "login" ? "Sign in" : "Sign up"}
            </button>
          ))}
        </div>

        {error && (
          <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {mode === "signup" && (
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">Full name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Password</label>
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
            />
          </div>

          {mode === "signup" && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm bg-white outline-none focus:border-[#FC8019]"
                  >
                    {Object.values(CITIES).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Default budget (₹)
                  </label>
                  <input
                    type="number"
                    min={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Delivery address (optional)
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Defaults to city centre"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">Diet</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["veg", "jain", "eggetarian", "nonveg"] as const).map((d) => (
                    <button
                      type="button"
                      key={d}
                      onClick={() => setDiet(d)}
                      className={`py-2 rounded-xl border text-xs font-bold capitalize transition-all cursor-pointer ${
                        diet === d
                          ? "bg-[#FFF2E6] border-[#FC8019] text-[#D46205]"
                          : "bg-white border-stone-200 text-stone-600"
                      }`}
                    >
                      {d === "eggetarian" ? "Egg" : d === "nonveg" ? "Non-veg" : d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Allergens to hard-block
                </label>
                <div className="flex flex-wrap gap-2">
                  {KNOWN_ALLERGENS.map((a) => {
                    const active = allergens.includes(a);
                    return (
                      <button
                        type="button"
                        key={a}
                        onClick={() => toggleAllergen(a)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                          active
                            ? "bg-rose-50 border-rose-300 text-rose-700"
                            : "bg-white border-stone-200 text-stone-600"
                        }`}
                      >
                        {active ? `✕ ${a.replace("_", " ")}` : a.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-[#FC8019] hover:bg-[#E06A08] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {mode === "login" ? "Sign in" : "Create account"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      <div className="md:col-span-5 space-y-4">
        <div className="bg-white rounded-3xl border border-[#E7E2DA] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-extrabold text-stone-900">1-Click Demo Accounts</h2>
          </div>
          <p className="text-xs text-stone-500">
            Pre-seeded personas for evaluators. Password: <code className="font-mono text-stone-700">TwiggyDemo@2026</code>
          </p>
          <div className="space-y-2">
            {DEMO_PERSONAS.map((p) => (
              <button
                key={p.email}
                disabled={busy}
                onClick={() => void handleDemo(p)}
                className="w-full text-left p-3 rounded-xl border border-stone-200 hover:border-[#FC8019] hover:bg-[#FFFAF5] transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-900">{p.name}</span>
                  <DietBadge diet={p.diet} />
                </div>
                <p className="text-[11px] text-stone-500 mt-0.5 font-mono">{p.email}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

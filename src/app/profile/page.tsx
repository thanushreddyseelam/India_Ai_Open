"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, KeyRound, Copy, Check, Save, Loader2, Terminal } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { CITIES, KNOWN_ALLERGENS } from "@/lib/constants";

export default function ProfilePage() {
  const { user, loadingAuth, refreshAuth } = useApp();
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [budget, setBudget] = useState(500);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [genBusy, setGenBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setDiet(user.diet);
      setAllergens(user.allergens);
      setCity(user.city);
      setAddress(user.address);
      setBudget(user.budget);
    }
  }, [user]);

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, diet, allergens, city, address, budget: Number(budget) }),
      });
      if (res.ok) {
        await refreshAuth();
        setSavedMsg("Profile saved! Guardrails updated everywhere (Web + MCP).");
      }
    } finally {
      setSaving(false);
    }
  };

  const generateToken = async () => {
    setGenBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "mcp-external-client" }),
      });
      if (res.ok) {
        const data = await res.json();
        setMcpToken(data.token);
      }
    } finally {
      setGenBusy(false);
    }
  };

  if (loadingAuth) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <Loader2 className="w-7 h-7 animate-spin text-[#FC8019]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 text-[#FC8019] mx-auto" />
        <h1 className="text-xl font-extrabold text-stone-900">Sign in to manage profile & MCP tokens</h1>
        <Link
          href="/auth"
          className="inline-flex px-5 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-bold"
        >
          Sign in / Demo Persona
        </Link>
      </div>
    );
  }

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const mcpUrl = `${origin}/mcp`;
  const tokenDisplay = mcpToken ?? "<YOUR_BEARER_TOKEN>";

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          command: "npx",
          args: [
            "mcp-remote",
            mcpUrl,
            "--header",
            `Authorization: Bearer ${tokenDisplay}`,
          ],
        },
      },
    },
    null,
    2
  );

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${tokenDisplay}`,
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 grid lg:grid-cols-12 gap-6 overflow-x-clip">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-6 min-w-0 bg-white rounded-3xl border border-[#E7E2DA] p-5 sm:p-6 space-y-4 shadow-sm h-fit"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <h1 className="text-lg font-extrabold text-stone-900">Safety Profile & Preferences</h1>
        </div>

        {savedMsg && (
          <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {savedMsg}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-stone-700 mb-1">Display name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
          />
        </div>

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
            <label className="block text-xs font-bold text-stone-700 mb-1">Default budget (₹)</label>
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
            Delivery address (immutable to MCP restaurant data)
          </label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-stone-700 mb-1.5">Diet mode</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(["veg", "jain", "eggetarian", "nonveg"] as const).map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => setDiet(d)}
                className={`py-2 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap ${
                  diet === d
                    ? "bg-[#FFF2E6] border-[#FC8019] text-[#D46205]"
                    : "bg-white border-stone-200 text-stone-600"
                }`}
              >
                {d === "eggetarian" ? "Egg" : d === "nonveg" ? "Non-veg" : d === "veg" ? "Veg" : "Jain"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-stone-700 mb-1.5">
            Allergens hard-blocked in code
          </label>
          <div className="flex flex-wrap gap-2">
            {KNOWN_ALLERGENS.map((a) => {
              const active = allergens.includes(a);
              return (
                <button
                  type="button"
                  key={a}
                  onClick={() =>
                    setAllergens((prev) =>
                      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
                    )
                  }
                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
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

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-[#FC8019] hover:bg-[#E06A08] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Profile
        </button>
      </form>

      {/* MCP Connection Studio */}
      <div className="lg:col-span-6 min-w-0 space-y-4">
        <div className="bg-stone-900 text-stone-100 rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="w-5 h-5 text-[#FC8019] shrink-0" />
              <h2 className="text-base sm:text-lg font-extrabold truncate">MCP Connection Studio</h2>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-900/60 text-emerald-300 border border-emerald-700 text-[10px] font-bold whitespace-nowrap shrink-0">
              Streamable HTTP
            </span>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs text-stone-400 font-semibold">Remote MCP Endpoint</p>
            <div className="flex items-center gap-2 min-w-0">
              <code className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-stone-800 text-orange-300 text-xs font-mono truncate">
                {mcpUrl}
              </code>
              <button
                onClick={() => void copy("url", mcpUrl)}
                aria-label="Copy MCP endpoint URL"
                title="Copy MCP endpoint URL"
                className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer shrink-0"
              >
                {copiedKey === "url" ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <button
              disabled={genBusy}
              onClick={() => void generateToken()}
              className="w-full py-2.5 rounded-xl bg-[#FC8019] hover:bg-[#E06A08] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              {genBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              Generate Personal MCP Bearer Token
            </button>
            {mcpToken && (
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-xl bg-stone-800 text-emerald-300 text-xs font-mono truncate">
                  {mcpToken}
                </code>
                <button
                  onClick={() => void copy("tok", mcpToken)}
                  aria-label="Copy bearer token"
                  title="Copy bearer token"
                  className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer shrink-0"
                >
                  {copiedKey === "tok" ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-stone-400 font-semibold">Cursor / MCP Inspector JSON</p>
              <button
                onClick={() => void copy("cursor", cursorConfig)}
                className="text-[11px] font-bold text-[#FC8019] hover:underline cursor-pointer"
              >
                {copiedKey === "cursor" ? "Copied!" : "Copy JSON"}
              </button>
            </div>
            <pre className="p-3 rounded-xl bg-stone-950 text-[11px] font-mono text-stone-300 overflow-x-auto max-w-full">
              {cursorConfig}
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-stone-400 font-semibold">Claude Desktop JSON</p>
              <button
                onClick={() => void copy("claude", claudeConfig)}
                className="text-[11px] font-bold text-[#FC8019] hover:underline cursor-pointer"
              >
                {copiedKey === "claude" ? "Copied!" : "Copy JSON"}
              </button>
            </div>
            <pre className="p-3 rounded-xl bg-stone-950 text-[11px] font-mono text-stone-300 overflow-x-auto max-w-full">
              {claudeConfig}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

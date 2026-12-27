"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ShieldCheck, KeyRound, Copy, Check, Save, Loader2, Terminal, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { SuccessTick } from "@/components/MotionPrimitives";
import { CITIES, KNOWN_ALLERGENS } from "@/lib/constants";

export function ProfileClient() {
  const { user, loadingAuth, refreshAuth } = useApp();
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [budget, setBudget] = useState(500);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [genBusy, setGenBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showDevMcp, setShowDevMcp] = useState(false);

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
    setSaveError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, diet, allergens, city, address, budget: Number(budget) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not save profile.");
      await refreshAuth();
      setSavedMsg("Profile saved! Safety rules are active across web and MCP.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save profile.");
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
      <div className="grid lg:grid-cols-12 gap-6" aria-label="Loading profile">
        <div className="lg:col-span-7 glass-card rounded-[var(--radius-xl)] p-6 space-y-4">
          <div className="h-6 w-1/3 rounded-md skeleton-shimmer" />
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="h-11 rounded-xl skeleton-shimmer" />
            <div className="h-11 rounded-xl skeleton-shimmer" />
          </div>
          <div className="h-24 w-full rounded-xl skeleton-shimmer" />
          <div className="h-11 w-40 rounded-xl skeleton-shimmer" />
        </div>
        <div className="lg:col-span-5 glass-card rounded-[var(--radius-xl)] p-6 space-y-4">
          <div className="h-5 w-1/2 rounded-md skeleton-shimmer" />
          <div className="h-20 w-full rounded-xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-12 px-4 text-center space-y-4 glass-card rounded-[var(--radius-xl)]">
        <ShieldCheck className="w-10 h-10 text-[var(--accent-text)] mx-auto" />
        <h2 className="font-display text-xl font-extrabold text-[var(--ink)]">
          Sign in to manage safety rules &amp; MCP tokens
        </h2>
        <p className="text-sm text-[var(--ink-muted)]">
          Connect Claude Desktop, Cursor, or any MCP client using your personal bearer token.
        </p>
        <Link
          href="/auth"
          className="btn-primary inline-flex px-5 py-3 min-h-[44px] items-center text-sm"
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
    <div className="grid lg:grid-cols-12 gap-6 overflow-x-clip">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-6 min-w-0 glass-card rounded-[var(--radius-xl)] p-5 sm:p-6 space-y-4 h-fit"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[var(--success-text)]" />
          <h2 className="font-display text-lg font-extrabold text-[var(--ink)]">
            Dietary &amp; Delivery Settings
          </h2>
        </div>

        {savedMsg && (
          <div className="text-xs font-semibold text-[var(--success-text)] bg-[var(--success-soft)] border border-[var(--success)]/40 rounded-xl px-3 py-2.5 flex items-center gap-2">
            <SuccessTick show />
            <span>{savedMsg}</span>
          </div>
        )}

        {saveError && (
          <div className="text-xs font-semibold text-[var(--danger-text)] bg-[var(--danger-soft)] border border-[var(--danger)]/40 rounded-xl px-3 py-2 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {saveError}
          </div>
        )}

        <div>
          <label htmlFor="profile-name" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
            Display name
          </label>
          <input
            id="profile-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="profile-city" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
              City
            </label>
            <select
              id="profile-city"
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
            <label htmlFor="profile-budget" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
              Default budget (₹)
            </label>
            <input
              id="profile-budget"
              type="number"
              min={50}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="profile-address" className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
            Delivery address
          </label>
          <input
            id="profile-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="bazaar-input w-full px-3.5 py-2.5 min-h-[44px] text-sm"
          />
        </div>

        <div>
          <p className="block text-xs font-bold text-[var(--ink-secondary)] mb-1.5">Diet mode</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(["veg", "jain", "eggetarian", "nonveg"] as const).map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => setDiet(d)}
                aria-pressed={diet === d}
                className={`py-2.5 min-h-[42px] rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap btn-tactile ${
                  diet === d
                    ? "bg-[var(--accent-soft)] border-[var(--border-strong)] text-[var(--accent-text)]"
                    : "bg-[var(--surface-solid)] border-[var(--border)] text-[var(--ink-secondary)]"
                }`}
              >
                {d === "eggetarian" ? "Egg" : d === "nonveg" ? "Non-veg" : d === "veg" ? "Veg" : "Jain"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="block text-xs font-bold text-[var(--ink-secondary)] mb-1.5">
            Allergens blocked automatically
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
                  onClick={() =>
                    setAllergens((prev) =>
                      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
                    )
                  }
                  className={`px-3.5 py-2 min-h-[38px] rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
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

        <button
          type="submit"
          disabled={saving}
          className="btn-primary w-full py-3 min-h-[46px] text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Profile
        </button>
      </form>

      {/* Connect External AI Assistants (Collapsible Advanced Section) */}
      <div className="lg:col-span-6 min-w-0">
        <div className="glass-card border-[var(--violet)]/35 rounded-[var(--radius-xl)] p-5 sm:p-6 space-y-4 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDevMcp((v) => !v)}
            aria-expanded={showDevMcp}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--violet-soft)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <Terminal className="w-4 h-4 text-[var(--violet-text)]" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-extrabold text-[var(--ink)] truncate">
                  Connect External AI Assistants
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Optional setup for Claude Desktop, Cursor, or MCP Inspector
                </p>
              </div>
            </div>
            {showDevMcp ? (
              <ChevronUp className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
            )}
          </button>

          {showDevMcp && (
            <div className="space-y-4 pt-2 border-t border-[var(--border-subtle)]">
              <div className="space-y-1.5">
                <p className="text-xs text-[var(--ink-muted)] font-semibold">Remote MCP Endpoint</p>
                <div className="flex items-center gap-2 min-w-0">
                  <code className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[var(--code-bg)] border border-[var(--border)] text-[#FFAD42] text-xs font-mono truncate">
                    {mcpUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copy("url", mcpUrl)}
                    aria-label="Copy MCP endpoint URL"
                    className="btn-secondary min-w-[42px] min-h-[42px] px-3 py-2 flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0"
                  >
                    {copiedKey === "url" ? (
                      <Check className="w-4 h-4 text-[var(--success-text)]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">{copiedKey === "url" ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={genBusy}
                  onClick={() => void generateToken()}
                  className="btn-primary w-full py-2.5 min-h-[44px] text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {genBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  Generate Personal Access Token
                </button>
                {mcpToken && (
                  <div className="flex items-center gap-2">
                    <code className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[var(--code-bg)] border border-[var(--border)] text-[var(--success-text)] text-xs font-mono truncate">
                      {mcpToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copy("tok", mcpToken)}
                      aria-label="Copy bearer token"
                      className="btn-secondary min-w-[42px] min-h-[42px] px-3 py-2 flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0"
                    >
                      {copiedKey === "tok" ? (
                        <Check className="w-4 h-4 text-[var(--success-text)]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">{copiedKey === "tok" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[var(--ink-muted)] font-semibold">Cursor / MCP Inspector JSON</p>
                  <button
                    type="button"
                    onClick={() => void copy("cursor", cursorConfig)}
                    className="text-[11px] font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    {copiedKey === "cursor" ? "Copied!" : "Copy JSON"}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-[var(--code-bg)] border border-[var(--border)] text-[11px] font-mono text-[#E9DFFF] overflow-x-auto max-w-full">
                  {cursorConfig}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[var(--ink-muted)] font-semibold">Claude Desktop JSON</p>
                  <button
                    type="button"
                    onClick={() => void copy("claude", claudeConfig)}
                    className="text-[11px] font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    {copiedKey === "claude" ? "Copied!" : "Copy JSON"}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-[var(--code-bg)] border border-[var(--border)] text-[11px] font-mono text-[#E9DFFF] overflow-x-auto max-w-full">
                  {claudeConfig}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

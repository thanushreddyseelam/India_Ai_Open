"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "motion/react";
import {
  Sparkles,
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Wrench,
  RotateCcw,
  Clock,
  Heart,
  Zap,
  ArrowRight,
  Lock,
  Loader2,
  KeyRound,
  AlertOctagon,
  ShoppingBag,
  X,
} from "lucide-react";
import { useApp, type CartState } from "./AppProvider";
import { DietBadge } from "./FoodBadges";
import { LiveCartPanel } from "./LiveCartPanel";
import type { TrackedOrder } from "./InlineOrderTracker";
import { HeroLampStage } from "./HeroLampStage";
import { GenieOrb, GenieThinkingOrb, MagneticButton, MicWaveform, SafetyShieldPulse } from "./MotionPrimitives";
import { SafetyPassport, type SafetyPassportData } from "./SafetyPassport";
import { DEMO_PERSONAS } from "@/lib/constants";

const InlineOrderTracker = dynamic(
  () => import("./InlineOrderTracker").then((m) => m.InlineOrderTracker),
  {
    ssr: false,
    loading: () => (
      <div className="glass-card rounded-2xl p-4 text-xs text-[var(--ink-muted)]">
        Loading live tracker...
      </div>
    ),
  }
);

interface ToolCallItem {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "ok" | "blocked" | "error";
  guardrailCode?: string;
  injectionNeutralized?: boolean;
  latencyMs?: number;
  summary?: string;
}

interface PreviewCardData {
  confirmation_id: string;
  total: number;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  eta_minutes: number | null;
  delivery_address: string;
  requires_high_value_confirmation: boolean;
  exceeds_budget: boolean;
  safety_passport?: SafetyPassportData;
  warnings: string[];
  restaurant?: { name: string; city: string; id: string };
  items?: { dishId: string; name: string; quantity: number; lineTotal: number }[];
}

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolCallItem[];
  preview?: PreviewCardData | null;
  orderCreated?: TrackedOrder | null;
  latencyMs?: number;
  streaming?: boolean;
}

function formatLatency(ms?: number): string {
  if (ms === undefined) return "";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) {
      return (
        <strong key={i} className="font-bold text-[var(--ink)]">
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith("*") && p.endsWith("*") && !p.startsWith("**") && p.length > 2) {
      return (
        <em key={i} className="italic text-[var(--ink-secondary)]">
          {p.slice(1, -1)}
        </em>
      );
    }
    if (p.startsWith("`") && p.endsWith("`") && p.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded-md bg-[var(--violet-soft)] text-[var(--violet-text)] text-[12px] font-mono"
        >
          {p.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function renderRichMarkdown(text: string): React.ReactNode {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];
  let listType: "ul" | "ol" | null = null;

  const flushList = (key: string) => {
    if (!listType || listItems.length === 0) return;
    if (listType === "ul") {
      blocks.push(
        <ul key={key} className="list-disc pl-5 space-y-1 my-1.5">
          {listItems}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={key} className="list-decimal pl-5 space-y-1 my-1.5">
          {listItems}
        </ol>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`l_${idx}`);
      return;
    }
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList(`l_${idx}`);
      blocks.push(
        <h4 key={`h_${idx}`} className="font-display text-[13px] font-extrabold text-[var(--ink)] mt-2 mb-1">
          {renderInlineMarkdown(headingMatch[1])}
        </h4>
      );
      return;
    }
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listType !== "ul") {
        flushList(`l_${idx}`);
        listType = "ul";
      }
      listItems.push(<li key={`li_${idx}`}>{renderInlineMarkdown(bulletMatch[1])}</li>);
      return;
    }
    const numMatch = line.match(/^\d+\.\s+(.+)$/);
    if (numMatch) {
      if (listType !== "ol") {
        flushList(`l_${idx}`);
        listType = "ol";
      }
      listItems.push(<li key={`li_${idx}`}>{renderInlineMarkdown(numMatch[1])}</li>);
      return;
    }
    flushList(`l_${idx}`);
    blocks.push(
      <p key={`p_${idx}`} className="my-1 leading-relaxed">
        {renderInlineMarkdown(line)}
      </p>
    );
  });

  flushList("l_end");
  return <div className="space-y-0.5">{blocks}</div>;
}

const FRIENDLY_TOOL_NAMES: Record<string, string> = {
  search_restaurants: "Searched nearby kitchens",
  get_menu: "Checked menu & safety",
  add_to_cart: "Added dish to cart",
  update_cart_item: "Updated item quantity",
  remove_from_cart: "Removed item from cart",
  clear_cart: "Cleared cart",
  view_cart: "Checked your cart",
  preview_order: "Prepared order preview",
  place_order: "Placed order",
  track_order: "Checked delivery status",
  cancel_order: "Cancelled order",
};

const FRIENDLY_GUARD_LABELS: Record<string, string> = {
  ALLERGEN_VIOLATION: "Allergy guard",
  DIET_VIOLATION: "Diet guard",
  RESTAURANT_CLOSED: "Kitchen closed",
  BUDGET_APPROVAL_REQUIRED: "Budget check",
  HIGH_VALUE_CONFIRMATION_REQUIRED: "High-value check",
  HIGH_VALUE_RECONFIRM_REQUIRED: "High-value check",
  EXPLICIT_CONSENT_REQUIRED: "Awaiting confirmation",
  CONFIRMATION_TURN_GATE: "Preview first",
};

function buildWhyLine(m: ChatMsg): string | null {
  if (m.streaming || !m.content) return null;
  const realTools = (m.toolCalls ?? []).filter((t) => t.id !== "searching_init");
  if (realTools.length === 0) {
    if (m.content.includes("?")) {
      return "Why: Asked 1 clarifying question before modifying your cart.";
    }
    return null;
  }
  const labels = [...new Set(realTools.map((t) => FRIENDLY_TOOL_NAMES[t.name] ?? t.name))];
  const blocked = realTools.some((t) => t.status === "blocked");
  const filtered = realTools.some((t) => t.injectionNeutralized);
  const checks = ["diet", "allergens", "budget"];
  if (blocked) checks.push("safety block triggered");
  if (filtered) checks.push("unsafe menu text filtered");
  if (m.preview) checks.push("confirmation gate");
  return `Why: Acted (${labels.slice(0, 3).join(", ")}) · Real checks: ${checks.join(", ")}`;
}

function ToolTraceAccordion({ tools }: { tools: ToolCallItem[] }) {
  const [open, setOpen] = useState(false);
  if (!tools.length) return null;
  const blockedCount = tools.filter((t) => t.status === "blocked").length;
  const injectionCount = tools.filter((t) => t.injectionNeutralized).length;

  return (
    <div className="mb-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <Wrench className="w-3.5 h-3.5 text-[var(--accent-text)]" />
          <span>
            {tools.length} step{tools.length > 1 ? "s" : ""} completed
          </span>
          {blockedCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[var(--danger-soft)] text-[var(--danger-text)] font-bold text-[10px] border border-[var(--danger)]/30">
              {blockedCount} safety check{blockedCount > 1 ? "s" : ""}
            </span>
          )}
          {injectionCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--warning-soft)] text-[var(--warning-text)] font-bold text-[10px] border border-[var(--warning)]/30">
              <ShieldAlert className="w-2.5 h-2.5" />
              Unsafe text filtered
            </span>
          )}
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-solid)] px-3 py-2.5 space-y-2.5">
          {tools.map((t) => (
            <div
              key={t.id}
              className="relative pl-4 pb-1 text-[11px] space-y-1 border-l-2 border-[var(--border)] last:border-l-transparent"
            >
              <span
                className={`absolute -left-[5px] top-1 w-2 h-2 rounded-full ${
                  t.status === "running"
                    ? "bg-[var(--accent)] shadow-[var(--shadow-glow)] animate-pulse-dot"
                    : t.status === "ok"
                    ? "bg-[var(--success)] shadow-[0_0_8px_rgba(182,255,59,0.75)]"
                    : t.status === "blocked"
                    ? "bg-[var(--danger)] shadow-[0_0_8px_rgba(255,77,109,0.75)]"
                    : "bg-[var(--warning)]"
                }`}
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--ink)] flex-wrap">
                  <span>{FRIENDLY_TOOL_NAMES[t.name] ?? "Checked details"}</span>
                  {t.guardrailCode && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--danger-soft)] text-[var(--danger-text)] text-[10px] font-bold">
                      {FRIENDLY_GUARD_LABELS[t.guardrailCode] ?? "Safety check"}
                    </span>
                  )}
                </div>
              </div>
              {t.summary &&
                (t.status === "blocked" ? (
                  <SafetyShieldPulse reason={t.summary} />
                ) : (
                  <p className="text-[var(--ink-secondary)]">{t.summary}</p>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function getTimeHint() {
  const istHour =
    (new Date().getUTCHours() + 5 + (new Date().getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
  if (istHour >= 6 && istHour < 11) {
    return { label: "Breakfast", prompt: "Quick South Indian breakfast under ₹250" };
  }
  if (istHour >= 11 && istHour < 16) {
    return { label: "Lunch", prompt: "Spicy lunch under ₹300 that arrives fast" };
  }
  if (istHour >= 16 && istHour < 19) {
    return { label: "Snacks", prompt: "Evening snacks or dessert under ₹200" };
  }
  return { label: "Dinner", prompt: "Highly rated dinner under ₹400" };
}

export function GenieWorkspace() {
  const { user, memory, cart, loadingAuth, refreshAuth, setCart } = useApp();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [recentConvs, setRecentConvs] = useState<{ id: string; title: string }[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<"none" | "cart" | "quick">("none");
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const voiceBaseRef = useRef<string>("");

  useEffect(() => {
    if (messages.length > 0 || sending) {
      const el = messagesScrollRef.current;
      if (el) {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      }
    }
  }, [messages, sending]);

  useEffect(() => {
    if (!user) {
      setRecentConvs([]);
      return;
    }
    fetch("/api/conversations", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { conversations: [] }))
      .then((d) => setRecentConvs(d.conversations ?? []))
      .catch(() => {});
  }, [user, conversationId]);

  const loadConversation = async (id: string) => {
    const res = await fetch(`/api/conversations?id=${encodeURIComponent(id)}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    const loaded: ChatMsg[] = (data.messages ?? []).map(
      (m: {
        id: string;
        role: "user" | "assistant";
        content: string;
        toolCalls?: ToolCallItem[];
        metadata?: {
          preview?: PreviewCardData;
          orderCreated?: TrackedOrder;
          latencyMs?: number;
        };
      }) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        toolCalls: m.toolCalls,
        preview: m.metadata?.preview ?? null,
        orderCreated: m.metadata?.orderCreated ?? null,
        latencyMs: m.metadata?.latencyMs,
      })
    );
    setConversationId(id);
    setMessages(loaded);
    setShowHistory(false);
  };

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const speak = (text: string) => {
    if (!ttsEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/[*`#]/g, "").slice(0, 350);
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = "en-IN";
    u.rate = 1.03;
    window.speechSynthesis.speak(u);
  };

  const toggleVoice = () => {
    // Stop Genie from speaking whenever the user starts speaking
    stopSpeaking();
    setVoiceNotice(null);

    if (voiceActive) {
      recognitionRef.current?.stop();
      setVoiceActive(false);
      return;
    }
    type SpeechRec = {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; [k: number]: { transcript: string } }>;
      }) => void;
      onend: () => void;
      onerror: (e: { error?: string }) => void;
      start: () => void;
      stop: () => void;
      abort: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setVoiceNotice("Voice input isn't supported in this browser. You can type your order below.");
      return;
    }

    voiceBaseRef.current = input.trim();
    const rec = new SR();
    rec.lang = "en-IN";
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (e) => {
      const segments: string[] = [];
      for (let i = 0; i < e.results.length; i++) {
        const piece = e.results[i]?.[0]?.transcript?.trim() ?? "";
        if (!piece) continue;
        const prev = segments[segments.length - 1];
        if (prev && piece.toLowerCase().startsWith(prev.toLowerCase())) {
          segments[segments.length - 1] = piece;
        } else if (prev && prev.toLowerCase() === piece.toLowerCase()) {
          continue;
        } else {
          segments.push(piece);
        }
      }
      const spoken = segments.join(" ").trim();
      const base = voiceBaseRef.current;
      if (spoken) {
        setInput(base ? `${base} ${spoken}` : spoken);
      }
    };
    rec.onend = () => {
      setVoiceActive(false);
      recognitionRef.current = null;
    };
    rec.onerror = (e) => {
      setVoiceActive(false);
      recognitionRef.current = null;
      if (e?.error === "not-allowed" || e?.error === "service-not-allowed") {
        setVoiceNotice("Microphone access was denied. No worries — type your order below.");
      } else if (e?.error && e.error !== "aborted" && e.error !== "no-speech") {
        setVoiceNotice("Voice capture stopped. You can edit or type your message below.");
      }
    };
    recognitionRef.current = rec;
    setVoiceActive(true);
    try {
      rec.start();
    } catch {
      setVoiceActive(false);
      recognitionRef.current = null;
      setVoiceNotice("Could not start microphone. Please type your order below.");
    }
  };

  const handleDemoLogin = async (email: string) => {
    setDemoLoading(email);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) await refreshAuth();
    } finally {
      setDemoLoading(null);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending || !user) return;
    if (voiceActive) {
      recognitionRef.current?.stop();
      setVoiceActive(false);
    }
    voiceBaseRef.current = "";
    setInput("");
    setSending(true);

    const userMsgId = `u_${Date.now()}`;
    const assistantMsgId = `a_${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: text },
      {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        toolCalls: [
          {
            id: "searching_init",
            name: "search_restaurants",
            args: {},
            status: "running",
            summary: "Searching kitchens & safety rules...",
          },
        ],
        streaming: true,
      },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: conversationId ?? undefined, message: text }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: err.error || "Something went wrong.", streaming: false }
              : m
          )
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const evt = JSON.parse(line) as Record<string, unknown>;
            if (evt.type === "meta" && typeof evt.conversationId === "string") {
              setConversationId(evt.conversationId);
            } else if (evt.type === "delta" && typeof evt.text === "string") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, content: m.content + evt.text } : m
                )
              );
            } else if (evt.type === "tool_start" && evt.tool) {
              const t = evt.tool as { id: string; name: string; args: Record<string, unknown> };
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        toolCalls: [
                          ...(m.toolCalls ?? []).filter((x) => x.id !== "searching_init"),
                          { ...t, status: "running" },
                        ],
                      }
                    : m
                )
              );
            } else if (evt.type === "tool_result" && evt.tool) {
              const t = evt.tool as ToolCallItem;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, toolCalls: (m.toolCalls ?? []).map((x) => (x.id === t.id ? t : x)) }
                    : m
                )
              );
            } else if (evt.type === "cart" && evt.cart) {
              setCart(evt.cart as CartState);
            } else if (evt.type === "preview" && evt.preview) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, preview: evt.preview as PreviewCardData }
                    : m
                )
              );
            } else if (evt.type === "order_created" && evt.order) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, orderCreated: evt.order as TrackedOrder }
                    : m
                )
              );
              void refreshAuth();
            } else if (evt.type === "done") {
              if (evt.cart) setCart(evt.cart as CartState);
              const reply = typeof evt.reply === "string" ? evt.reply : "";
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: reply || m.content,
                        toolCalls: (m.toolCalls ?? []).filter((x) => x.id !== "searching_init"),
                        latencyMs: typeof evt.latencyMs === "number" ? evt.latencyMs : undefined,
                        streaming: false,
                      }
                    : m
                )
              );
              if (reply) speak(reply);
            } else if (evt.type === "error") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: String(evt.error || "Agent error."),
                        toolCalls: (m.toolCalls ?? []).filter((x) => x.id !== "searching_init"),
                        streaming: false,
                      }
                    : m
                )
              );
            }
          } catch {}
        }
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: err instanceof Error ? err.message : "Network error",
                streaming: false,
              }
            : m
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDirect = async (preview: PreviewCardData) => {
    const parts: string[] = [];
    if (preview.requires_high_value_confirmation) {
      parts.push(`placing this high-value order for ₹${preview.total}`);
    }
    if (preview.exceeds_budget) {
      parts.push(`exceeding my budget for ₹${preview.total}`);
    }
    await sendMessage(
      parts.length > 0
        ? `Yes, I explicitly confirm and approve ${parts.join(" and ")}.`
        : "Yes, please place the order."
    );
  };

  const handleNewChat = () => {
    setMessages([]);
    setConversationId(null);
  };

  // Signed-out Midnight Luxury Hero state (must sit before any conditional returns)
  const [heroGlow, setHeroGlow] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 40,
    active: false,
  });
  const [enableDesktopGlow, setEnableDesktopGlow] = useState(false);

  useEffect(() => {
    const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setEnableDesktopGlow(Boolean(fine && !reduced));
  }, []);

  if (loadingAuth) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 w-full grid lg:grid-cols-12 gap-8" aria-label="Loading workspace">
        <div className="lg:col-span-7 space-y-5">
          <div className="h-7 w-56 rounded-full skeleton-shimmer" />
          <div className="h-14 w-4/5 rounded-2xl skeleton-shimmer" />
          <div className="h-20 w-full rounded-2xl skeleton-shimmer" />
          <div className="h-44 w-full rounded-2xl skeleton-shimmer" />
        </div>
        <div className="lg:col-span-5 glass-card rounded-[var(--radius-xl)] p-6 space-y-3">
          <div className="h-6 w-1/2 rounded-md skeleton-shimmer" />
          <div className="h-14 w-full rounded-xl skeleton-shimmer" />
          <div className="h-14 w-full rounded-xl skeleton-shimmer" />
          <div className="h-14 w-full rounded-xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        onMouseMove={(e) => {
          if (!enableDesktopGlow) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHeroGlow({
            x: ((e.clientX - rect.left) / rect.width) * 100,
            y: ((e.clientY - rect.top) / rect.height) * 100,
            active: true,
          });
        }}
        onMouseLeave={() => setHeroGlow((g) => ({ ...g, active: false }))}
        className="relative max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 lg:py-20 w-full overflow-x-clip"
      >
        {enableDesktopGlow && (
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:block absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: heroGlow.active ? 1 : 0.45,
              background: `radial-gradient(520px circle at ${heroGlow.x}% ${heroGlow.y}%, rgba(255, 107, 53, 0.12), rgba(255, 200, 87, 0.05) 45%, transparent 72%)`,
            }}
          />
        )}
        <div className="relative z-10 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--gold)] text-xs font-bold">
              <Zap className="w-3.5 h-3.5 text-[var(--accent)]" />
              Midnight Luxury · Safe AI Food Ordering
            </div>
            <h2 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[var(--ink)] leading-[1.06]">
              Your Midnight Cravings,{" "}
              <span className="bg-gradient-to-r from-[#FF6B35] via-[#FF9E44] to-[#FFC857] bg-clip-text text-transparent">
                Granted.
              </span>
            </h2>
            <p className="text-sm sm:text-lg text-[var(--ink-secondary)] leading-relaxed max-w-2xl">
              Discover 120 restaurants across 6 Indian cities with Hinglish &amp; voice ordering,
              live delivery tracking, group carts, and code-enforced allergen, diet, and budget
              protection.
            </p>
            <HeroLampStage />
            <div className="relative rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)]">
              <img
                src="/images/hero-bazaar.webp"
                alt="Midnight Food Bazaar — illustrative dishes"
                loading="lazy"
                className="w-full h-44 sm:h-52 object-cover"
              />
              <span className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded-md bg-black/75 text-[10px] font-semibold text-[#F5F1EA]">
                Illustrative Midnight Dishes
              </span>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3">
              <MagneticButton className="w-full sm:w-auto">
                <Link
                  href="/restaurants"
                  className="btn-primary inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm w-full sm:w-auto"
                >
                  Explore Midnight Menu
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </MagneticButton>
              <MagneticButton className="w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    document.getElementById("demo-personas")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="btn-secondary inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm font-bold w-full sm:w-auto cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[var(--gold)]" />
                  Ask Genie
                </button>
              </MagneticButton>
              <Link
                href="/auth"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 min-h-[48px] text-xs font-bold text-[var(--ink-secondary)] hover:text-[var(--gold)] transition-colors"
              >
                Create free account →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {[
                {
                  title: "Allergen & Diet Guards",
                  desc: "Hard-blocked in code before anything enters your cart.",
                  Icon: AlertOctagon,
                  color: "text-[var(--danger-text)]",
                },
                {
                  title: "Preview Before Pay",
                  desc: "Fresh confirmation & separate approval over budget or ₹2,000.",
                  Icon: KeyRound,
                  color: "text-[var(--gold)]",
                },
                {
                  title: "Unsafe Text Shield",
                  desc: "Suspicious instructions inside menus are stripped automatically.",
                  Icon: ShieldCheck,
                  color: "text-[var(--success-text)]",
                },
              ].map((f, idx) => (
                <div
                  key={f.title}
                  style={{ animationDelay: `${idx * 70}ms` }}
                  className="glass-card card-hover animate-fade-up rounded-2xl p-4"
                >
                  <f.Icon className={`w-5 h-5 ${f.color} mb-2`} />
                  <p className="font-display text-xs font-extrabold text-[var(--ink)]">{f.title}</p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div id="demo-personas" className="lg:col-span-5 animate-fade-up scroll-mt-24" style={{ animationDelay: "120ms" }}>
            <div className="glass-card rounded-[var(--radius-xl)] p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[var(--ink)]">
                  Try a 1-click Demo Persona
                </h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Each click launches an isolated session — test diets, allergies, and Hinglish right away.
                </p>
              </div>
              <div className="space-y-2.5">
                {DEMO_PERSONAS.map((p) => (
                  <button
                    key={p.email}
                    type="button"
                    disabled={demoLoading !== null}
                    onClick={() => void handleDemoLogin(p.email)}
                    className="btn-secondary w-full text-left p-3.5 min-h-[56px] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[var(--ink)]">{p.name}</span>
                        <DietBadge diet={p.diet} />
                      </div>
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                        {p.city} · Budget ₹{p.budget} · No {p.allergens.join(", ")}
                      </p>
                    </div>
                    {demoLoading === p.email ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)] shrink-0" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
              <div className="pt-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5 flex-wrap">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                Your diet, allergies, and budget are enforced automatically on every order.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const timeHint = getTimeHint();
  const quickPrompts = [
    "I have ₹200",
    "Spicy vegetarian food",
    "Combo for two under ₹500",
    timeHint.prompt,
    "spicy veg khana ₹300 ke andar",
  ];

  const blockedCartItems = (cart?.items ?? []).filter((i) => i.safetyOverride || !i.safe);

  return (
    <div className="max-w-[1600px] mx-auto w-full px-2.5 sm:px-4 lg:px-6 py-2.5 sm:py-4 flex flex-col md:grid md:grid-cols-12 gap-3 lg:gap-4 flex-1 min-w-0">
      {/* Phone / Tablet compact action bar for Quick Prompts & Cart Bottom Sheet */}
      <div className="lg:hidden flex items-center gap-2 shrink-0 md:col-span-12">
        <button
          type="button"
          onClick={() => setMobileSheet("quick")}
          className="btn-secondary flex-1 min-h-[44px] px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-[var(--success-text)] shrink-0" />
          <span>Safety &amp; Prompts</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileSheet("cart")}
          className={`md:hidden flex-1 min-h-[44px] px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            cart?.itemCount ? "btn-primary" : "btn-secondary"
          }`}
        >
          <ShoppingBag className="w-4 h-4 shrink-0" />
          <span>{cart?.itemCount ? `Cart (${cart.itemCount}) · ₹${cart.total}` : "Cart"}</span>
        </button>
      </div>

      {/* LEFT SIDEBAR: Profile, Memory, Quick Prompts (Desktop lg+) */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-3 sm:gap-4 lg:sticky lg:top-20 lg:self-start lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto pr-0.5 min-w-0">
        <div className="glass-card rounded-[var(--radius-lg)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
              Active Safety Profile
            </h2>
            <Link
              href="/profile"
              className="text-[11px] font-bold text-[var(--accent-text)] hover:underline"
            >
              Edit
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <DietBadge diet={user.diet} />
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-muted)] text-[var(--ink-secondary)] border border-[var(--border)]">
              {user.city}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-muted)] text-[var(--ink-secondary)] border border-[var(--border)]">
              ₹{user.budget} budget
            </span>
          </div>
          {user.allergens.length > 0 ? (
            <div className="rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/35 px-3 py-2 text-[11px] text-[var(--danger-text)] font-semibold capitalize">
              Blocked: {user.allergens.map((a) => a.replace("_", " ")).join(", ")}
            </div>
          ) : (
            <p className="text-[11px] text-[var(--ink-muted)]">No allergens configured.</p>
          )}
        </div>

        {memory && memory.totalOrders > 0 && (
          <div className="glass-card rounded-[var(--radius-lg)] border-[var(--border-strong)] p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 font-display text-xs font-extrabold text-[var(--ink)]">
              <Heart className="w-3.5 h-3.5 text-[var(--accent)] fill-[var(--accent)]" />
              Your Usual
            </div>
            <p className="text-[11px] text-[var(--ink-secondary)]">{memory.summaryText}</p>
            {memory.usualDishes[0] && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheet("none");
                  void sendMessage(
                    `Order my usual ${memory.usualDishes[0].dishName} from ${memory.usualDishes[0].restaurantName}`
                  );
                }}
                className="btn-primary w-full py-2 px-3 min-h-[40px] text-[11px] cursor-pointer"
              >
                Reorder {memory.usualDishes[0].dishName}
              </button>
            )}
          </div>
        )}

        <div className="glass-card rounded-[var(--radius-lg)] p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 font-display text-xs font-extrabold text-[var(--ink)]">
            <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Try asking Genie ({timeHint.label})
          </div>
          <div className="space-y-1.5">
            {quickPrompts.map((p) => (
              <button
                key={p}
                type="button"
                disabled={sending}
                onClick={() => {
                  setMobileSheet("none");
                  void sendMessage(p);
                }}
                className="btn-secondary w-full text-left px-3 py-2.5 text-[12px] text-[var(--ink-secondary)] font-medium cursor-pointer"
              >
                “{p}”
              </button>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-[var(--radius-lg)] p-4 space-y-2.5 border-[var(--violet)]/30">
          <div className="flex items-center gap-1.5 font-display text-xs font-extrabold text-[var(--ink)]">
            <ShieldCheck className="w-4 h-4 text-[var(--success-text)]" />
            Safety Built Into Every Order
          </div>
          <ul className="text-[11px] space-y-1.5 text-[var(--ink-secondary)]">
            <li>• Allergen &amp; diet hard-blocks</li>
            <li>• Closed kitchen protection</li>
            <li>• Chat restrictions remembered</li>
            <li>• Separate approval over budget &amp; ₹2,000</li>
            <li>• Automatic unsafe-text filtering</li>
          </ul>
          <Link
            href="/profile"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-text)] hover:underline pt-1"
          >
            Update diet &amp; safety rules →
          </Link>
        </div>
      </aside>

      {/* CENTER: Streaming Genie Chat */}
      <section className="flex md:col-span-7 lg:col-span-6 glass-card rounded-[var(--radius-lg)] flex-col h-[calc(100dvh-226px)] sm:h-[calc(100dvh-164px)] md:h-[calc(100vh-148px)] lg:h-[calc(100vh-100px)] w-full max-w-2xl md:max-w-none mx-auto overflow-hidden min-w-0 animate-fade-up">
        <div className="px-3.5 sm:px-4 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2 bg-[var(--surface-muted)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <GenieOrb
              state={voiceActive ? "listening" : sending ? "thinking" : "idle"}
              size="md"
            />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-extrabold text-[var(--ink)] leading-none truncate">
                Genie <span className="hidden sm:inline">· Food Assistant</span>
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)] mt-1 flex items-center gap-1.5 whitespace-nowrap truncate">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    voiceActive
                      ? "bg-[var(--accent)] animate-pulse"
                      : sending
                      ? "bg-[var(--gold)] animate-pulse"
                      : "bg-[var(--success)]"
                  }`}
                />
                {voiceActive
                  ? "Listening (English & Hinglish)..."
                  : sending
                  ? "Genie is thinking..."
                  : "English, Hinglish & Voice"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 relative shrink-0">
            {recentConvs.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowHistory(!showHistory)}
                  className="btn-secondary px-2.5 py-2 min-h-[38px] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  Chats ({recentConvs.length})
                </button>
                {showHistory && (
                  <div className="glass-card absolute right-0 mt-1.5 w-64 rounded-xl z-30 py-1 max-h-64 overflow-y-auto">
                    {recentConvs.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => void loadConversation(c.id)}
                        className={`w-full text-left px-3 py-2.5 text-xs truncate hover:bg-[var(--accent-soft)] cursor-pointer ${
                          c.id === conversationId
                            ? "font-bold text-[var(--accent-text)] bg-[var(--accent-soft)]"
                            : "text-[var(--ink-secondary)]"
                        }`}
                      >
                        {c.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setTtsEnabled(!ttsEnabled)}
              aria-label={ttsEnabled ? "Mute voice replies" : "Read replies aloud"}
              title={ttsEnabled ? "Mute voice replies" : "Read replies aloud"}
              className={`min-w-[38px] min-h-[38px] p-2 rounded-xl border text-xs transition-colors cursor-pointer flex items-center justify-center ${
                ttsEnabled
                  ? "bg-[var(--accent-soft)] border-[var(--border-strong)] text-[var(--accent-text)]"
                  : "border-[var(--border)] bg-[var(--surface-solid)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="Start new conversation"
                title="New conversation"
                className="btn-secondary min-w-[38px] min-h-[38px] p-2 flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div
          ref={messagesScrollRef}
          className={`flex-1 px-3.5 sm:px-4 py-4 space-y-4 overscroll-contain ${
            messages.length > 0 ? "overflow-y-auto" : "overflow-hidden"
          }`}
        >
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 space-y-4">
              <GenieOrb
                state={voiceActive ? "listening" : sending ? "thinking" : "idle"}
                size="md"
              />
              <div className="max-w-md space-y-1.5">
                <h3 className="font-display text-xl font-extrabold text-[var(--ink)]">
                  Hi {user.name.split(" ")[0]}! What are you craving?
                </h3>
                <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                  Every dish is checked against your{" "}
                  <strong className="text-[var(--ink)]">{user.diet}</strong> profile
                  {user.allergens.length > 0
                    ? ` and ${user.allergens.map((a) => a.replace("_", " ")).join(", ")} allergy`
                    : ""}
                  . Try edits like <em>“make it two”</em> or Hinglish like <em>“haan kar do”</em>.
                </p>
              </div>
              {blockedCartItems.length > 0 && (
                <div className="w-full max-w-md rounded-2xl border border-[var(--warning)]/45 bg-[var(--warning-soft)] p-3.5 text-left space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-[var(--warning-text)] font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Your cart has blocked item(s):{" "}
                      <strong className="text-[var(--ink)]">
                        {blockedCartItems.map((i) => i.name).join(", ")}
                      </strong>
                      . Would you like to keep them (add anyway) or remove them?
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() =>
                        void sendMessage(
                          `Keep ${blockedCartItems.map((i) => i.name).join(", ")} (add anyway) and preview my order`
                        )
                      }
                      className="btn-primary px-3 py-1.5 min-h-[36px] text-xs cursor-pointer"
                    >
                      Keep &amp; Preview
                    </button>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() =>
                        void sendMessage(
                          `Remove ${blockedCartItems.map((i) => i.name).join(", ")} from my cart`
                        )
                      }
                      className="btn-secondary px-3 py-1.5 min-h-[36px] text-xs font-bold text-[var(--danger-text)] cursor-pointer"
                    >
                      Remove blocked item
                    </button>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                {["I have ₹200", "Spicy vegetarian food", "Combo for two under ₹500"].map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(p)}
                    className="btn-secondary px-3.5 py-2 min-h-[38px] text-xs font-bold text-[var(--gold)] border-[var(--border-strong)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              {m.role === "user" ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#FF6B35] to-[#FF9E44] text-[#09090B] font-semibold px-4 py-2.5 text-sm leading-relaxed shadow-[var(--shadow-glow)]">
                  {m.content}
                </div>
              ) : (
                <div className="max-w-[94%] w-full space-y-2">
                  {m.toolCalls && m.toolCalls.length > 0 && (
                    <ToolTraceAccordion tools={m.toolCalls} />
                  )}

                  {(m.content || m.streaming) && (
                    <div className="rounded-2xl rounded-bl-sm bg-[var(--surface-muted)] border border-[var(--border)] px-4 py-3 text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {m.content ? (
                        renderRichMarkdown(m.content)
                      ) : (
                        <span className="inline-flex items-center gap-2.5 text-[var(--ink-muted)]">
                          <GenieThinkingOrb />
                          Searching kitchens &amp; safety rules...
                        </span>
                      )}
                      {(() => {
                        const why = buildWhyLine(m);
                        return why ? (
                          <p className="mt-2 pt-1.5 border-t border-[var(--border-subtle)] text-[10px] text-[var(--ink-muted)]">
                            {why}
                          </p>
                        ) : null;
                      })()}
                    </div>
                  )}

                  {m.preview && (
                    <div
                      className={`rounded-2xl border p-4 space-y-3 ${
                        m.preview.requires_high_value_confirmation || m.preview.exceeds_budget
                          ? "bg-[var(--warning-soft)] border-[var(--warning)]/45"
                          : "bg-[var(--surface-solid)] border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-extrabold text-[var(--ink)] flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-[var(--accent-text)]" />
                            Order Preview Ready
                          </p>
                          {m.preview.restaurant && (
                            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                              {m.preview.restaurant.name}
                              {m.preview.eta_minutes ? ` · ~${m.preview.eta_minutes} mins` : ""}
                            </p>
                          )}
                        </div>
                        <span className="font-display text-lg font-extrabold text-[var(--ink)]">
                          ₹{m.preview.total}
                        </span>
                      </div>

                      {m.preview.safety_passport && (
                        <SafetyPassport
                          passport={m.preview.safety_passport}
                          restaurantName={m.preview.restaurant?.name}
                          total={m.preview.total}
                          etaMinutes={m.preview.eta_minutes}
                        />
                      )}

                      {m.preview.requires_high_value_confirmation && (
                        <div className="rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/40 px-3 py-2 flex items-start gap-2 text-xs text-[var(--danger-text)] font-semibold">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          High-value order above ₹2,000! Please confirm explicitly before we place it.
                        </div>
                      )}

                      {m.preview.exceeds_budget && (
                        <div className="rounded-xl bg-[var(--warning-soft)] border border-[var(--warning)]/45 px-3 py-2 flex items-start gap-2 text-xs text-[var(--warning-text)] font-semibold">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          Exceeds your ₹{user.budget} budget! Separate approval is required to place this order.
                        </div>
                      )}

                      {m.preview.items && (
                        <div className="text-xs text-[var(--ink-secondary)] space-y-1 border-t border-[var(--border-subtle)] pt-2">
                          {m.preview.items.map((it) => (
                            <div key={it.dishId} className="flex justify-between">
                              <span>
                                {it.quantity}× {it.name}
                              </span>
                              <span className="font-semibold text-[var(--ink)]">₹{it.lineTotal}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => void handleConfirmDirect(m.preview!)}
                          className="btn-primary flex-1 py-2.5 px-3 min-h-[44px] text-xs cursor-pointer"
                        >
                          {m.preview.requires_high_value_confirmation || m.preview.exceeds_budget
                            ? `Yes, approve ₹${m.preview.total}`
                            : "Yes, place order"}
                        </button>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => void sendMessage("Cancel, wait let me change my cart.")}
                          className="btn-secondary py-2.5 px-3 min-h-[44px] text-xs font-bold cursor-pointer"
                        >
                          Edit / Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {m.orderCreated && (
                    <InlineOrderTracker
                      orderId={m.orderCreated.id}
                      initialOrder={m.orderCreated}
                    />
                  )}
                </div>
              )}
            </motion.div>
          ))}
          <div ref={bottomRef} />
        </div>

        {blockedCartItems.length > 0 && messages.length > 0 && (
          <div className="px-3.5 py-2 border-t border-[var(--warning)]/35 bg-[var(--warning-soft)] flex items-center justify-between gap-2 flex-wrap text-xs">
            <div className="flex items-center gap-2 text-[var(--warning-text)] font-semibold min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Blocked in cart: {blockedCartItems.map((i) => i.name).join(", ")}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(
                    `Keep ${blockedCartItems.map((i) => i.name).join(", ")} (add anyway)`
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-[var(--surface-solid)] border border-[var(--warning)]/45 text-[11px] font-bold text-[var(--warning-text)] cursor-pointer"
              >
                Keep anyway
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(
                    `Remove ${blockedCartItems.map((i) => i.name).join(", ")} from my cart`
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-[var(--surface-solid)] border border-[var(--danger)]/45 text-[11px] font-bold text-[var(--danger-text)] cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>
        )}

        {(voiceActive || voiceNotice) && (
          <div className="px-3.5 py-2 border-t border-[var(--border-subtle)] bg-[var(--surface-solid)] flex items-center justify-between gap-2 text-xs">
            {voiceActive ? (
              <div className="flex items-center gap-2 text-[var(--accent)] font-semibold">
                <MicWaveform active />
                <span>Listening (English &amp; Hinglish)... edit text below before sending</span>
              </div>
            ) : (
              <span className="text-[var(--ink-muted)]">{voiceNotice}</span>
            )}
            <button
              type="button"
              onClick={() => {
                if (voiceActive) recognitionRef.current?.stop();
                setVoiceActive(false);
                setVoiceNotice(null);
              }}
              className="text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-3 border-t border-[var(--border)] bg-[var(--surface-muted)] flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={voiceActive ? "Stop voice input" : "Start voice input"}
            title="Tap to talk (English & Hinglish)"
            className={`min-w-[44px] min-h-[44px] p-2.5 rounded-xl border shrink-0 cursor-pointer flex items-center justify-center gap-1 btn-tactile ${
              voiceActive
                ? "bg-[var(--accent)] border-[var(--accent)] text-[#09090B] animate-mic-ripple"
                : "border-[var(--border)] bg-[var(--surface-solid)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            }`}
          >
            {voiceActive ? (
              <>
                <MicOff className="w-4 h-4 shrink-0" />
                <MicWaveform active />
              </>
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
          <input
            value={input}
            onChange={(e) => {
              stopSpeaking();
              setInput(e.target.value);
            }}
            placeholder="Ask Genie for food or 'haan kar do'..."
            aria-label="Message Genie"
            className="bazaar-input flex-1 min-w-0 px-3.5 py-2.5 min-h-[44px] text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="btn-primary px-4 py-2.5 min-h-[44px] text-sm flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>

      {/* RIGHT: Sticky Live Cart Panel (Tablet 2-col md+ & Laptop lg+) */}
      <aside className="hidden md:block md:col-span-5 lg:col-span-3 md:sticky md:top-20 md:self-start min-w-0">
        <LiveCartPanel
          conversationId={conversationId}
          onAskGenie={(t) => void sendMessage(t)}
          onPreviewGenerated={(preview) => {
            if (typeof preview.conversationId === "string") {
              setConversationId(preview.conversationId);
            }
            setMessages((prev) => [
              ...prev,
              {
                id: `prev_${Date.now()}`,
                role: "assistant",
                content:
                  "Here's your fresh order preview. Say **yes** or click confirm below to place it!",
                preview: preview as unknown as PreviewCardData,
              },
            ]);
          }}
        />
      </aside>

      {/* Phone/Tablet Bottom Sheet for Cart & Quick Prompts */}
      <AnimatePresence>
        {mobileSheet !== "none" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileSheet("none");
            }}
            className="lg:hidden fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end justify-center"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              role="dialog"
              aria-modal="true"
              aria-label={mobileSheet === "cart" ? "Live Cart" : "Safety and Quick Prompts"}
              className="w-full max-w-xl max-h-[86dvh] bg-[var(--bg-elevated)] border-t border-[var(--border)] rounded-t-3xl flex flex-col overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)]">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-1 rounded-full bg-[var(--border-strong)] mr-1" aria-hidden="true" />
                  <h2 className="font-display text-sm font-extrabold text-[var(--ink)]">
                    {mobileSheet === "cart" ? "Your Cart" : "Safety Profile & Prompts"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheet("none")}
                  aria-label="Close sheet"
                  className="btn-secondary min-w-[44px] min-h-[44px] p-2 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                {mobileSheet === "cart" ? (
                  <LiveCartPanel
                    conversationId={conversationId}
                    onAskGenie={(t) => {
                      setMobileSheet("none");
                      void sendMessage(t);
                    }}
                    onPreviewGenerated={(preview) => {
                      if (typeof preview.conversationId === "string") {
                        setConversationId(preview.conversationId);
                      }
                      setMobileSheet("none");
                      setMessages((prev) => [
                        ...prev,
                        {
                          id: `prev_${Date.now()}`,
                          role: "assistant",
                          content:
                            "Here's your fresh order preview. Say **yes** or click confirm below to place it!",
                          preview: preview as unknown as PreviewCardData,
                        },
                      ]);
                    }}
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="glass-card rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
                          Active Profile
                        </span>
                        <Link
                          href="/profile"
                          onClick={() => setMobileSheet("none")}
                          className="text-xs font-bold text-[var(--accent-text)]"
                        >
                          Edit
                        </Link>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <DietBadge diet={user.diet} />
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-muted)] border border-[var(--border)]">
                          {user.city}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-muted)] border border-[var(--border)]">
                          ₹{user.budget} budget
                        </span>
                      </div>
                      {user.allergens.length > 0 && (
                        <div className="rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/35 px-3 py-2 text-xs text-[var(--danger-text)] font-semibold capitalize">
                          Blocked: {user.allergens.map((a) => a.replace("_", " ")).join(", ")}
                        </div>
                      )}
                    </div>
                    {memory && memory.totalOrders > 0 && (
                      <div className="glass-card rounded-2xl border-[var(--border-strong)] p-4 space-y-2">
                        <div className="flex items-center gap-1.5 font-display text-xs font-extrabold text-[var(--ink)]">
                          <Heart className="w-3.5 h-3.5 text-[var(--accent)] fill-[var(--accent)]" />
                          Your Usual
                        </div>
                        <p className="text-[11px] text-[var(--ink-secondary)]">{memory.summaryText}</p>
                        {memory.usualDishes[0] && (
                          <button
                            type="button"
                            onClick={() => {
                              setMobileSheet("none");
                              void sendMessage(
                                `Order my usual ${memory.usualDishes[0].dishName} from ${memory.usualDishes[0].restaurantName}`
                              );
                            }}
                            className="btn-primary w-full py-2 px-3 min-h-[40px] text-[11px] cursor-pointer"
                          >
                            Reorder {memory.usualDishes[0].dishName}
                          </button>
                        )}
                      </div>
                    )}
                    <div className="space-y-2">
                      {quickPrompts.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setMobileSheet("none");
                            void sendMessage(p);
                          }}
                          className="btn-secondary w-full text-left px-3.5 py-3 min-h-[44px] text-xs font-semibold cursor-pointer"
                        >
                          “{p}”
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

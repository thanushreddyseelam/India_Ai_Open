"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
} from "lucide-react";
import { useApp, type CartState } from "./AppProvider";
import { DietBadge } from "./FoodBadges";
import { LiveCartPanel } from "./LiveCartPanel";
import { InlineOrderTracker, type TrackedOrder } from "./InlineOrderTracker";
import { DEMO_PERSONAS } from "@/lib/constants";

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
        <strong key={i} className="font-bold text-stone-900">
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith("*") && p.endsWith("*") && !p.startsWith("**") && p.length > 2) {
      return (
        <em key={i} className="italic text-stone-700">
          {p.slice(1, -1)}
        </em>
      );
    }
    if (p.startsWith("`") && p.endsWith("`") && p.length > 2) {
      return (
        <code
          key={i}
          className="px-1 py-0.5 rounded bg-stone-200/70 text-stone-800 text-[12px] font-mono"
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
        <h4 key={`h_${idx}`} className="text-[13px] font-extrabold text-stone-900 mt-2 mb-1">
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

function ToolTraceAccordion({ tools }: { tools: ToolCallItem[] }) {
  const [open, setOpen] = useState(false);
  if (!tools.length) return null;
  const blockedCount = tools.filter((t) => t.status === "blocked").length;
  const injectionCount = tools.filter((t) => t.injectionNeutralized).length;

  return (
    <div className="mb-2 rounded-xl border border-stone-200 bg-stone-50/90 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-600 hover:bg-stone-100/80 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <Wrench className="w-3 h-3 text-[#FC8019]" />
          <span>
            {tools.length} MCP tool call{tools.length > 1 ? "s" : ""}
          </span>
          {blockedCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px]">
              {blockedCount} guardrail block{blockedCount > 1 ? "s" : ""}
            </span>
          )}
          {injectionCount > 0 && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
              <ShieldAlert className="w-2.5 h-2.5" />
              {injectionCount} injection neutralized
            </span>
          )}
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div className="border-t border-stone-200 divide-y divide-stone-100 bg-white">
          {tools.map((t) => (
            <div key={t.id} className="px-3 py-2 text-[11px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono font-bold text-stone-800">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      t.status === "running"
                        ? "bg-orange-500 animate-pulse-dot"
                        : t.status === "ok"
                        ? "bg-emerald-500"
                        : t.status === "blocked"
                        ? "bg-rose-500"
                        : "bg-amber-500"
                    }`}
                  />
                  {t.name}
                  {t.guardrailCode && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-sans text-[10px] font-bold">
                      {t.guardrailCode}
                    </span>
                  )}
                </div>
                {typeof t.latencyMs === "number" && (
                  <span className="text-stone-400 font-mono">{formatLatency(t.latencyMs)}</span>
                )}
              </div>
              {Object.keys(t.args || {}).length > 0 && (
                <pre className="text-[10px] text-stone-500 bg-stone-50 rounded p-1.5 overflow-x-auto">
                  {JSON.stringify(t.args)}
                </pre>
              )}
              {t.summary && <p className="text-stone-600">{t.summary}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function getTimeHint() {
  const istHour = (new Date().getUTCHours() + 5 + (new Date().getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
  if (istHour >= 6 && istHour < 11) return { label: "Breakfast", prompt: "Quick South Indian breakfast under ₹250" };
  if (istHour >= 11 && istHour < 16) return { label: "Lunch", prompt: "Spicy lunch under ₹300 that arrives fast" };
  if (istHour >= 16 && istHour < 19) return { label: "Snacks", prompt: "Evening snacks or dessert under ₹200" };
  return { label: "Dinner", prompt: "Highly rated dinner under ₹400" };
}

export function GenieWorkspace() {
  const { user, memory, cart, loadingAuth, refreshAuth, setCart } = useApp();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [recentConvs, setRecentConvs] = useState<{ id: string; title: string }[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "cart" | "quick">("chat");
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const voiceBaseRef = useRef<string>("");

  useEffect(() => {
    if (messages.length > 0 || sending) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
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
    const res = await fetch(`/api/conversations?id=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const loaded: ChatMsg[] = (data.messages ?? []).map(
      (m: {
        id: string;
        role: "user" | "assistant";
        content: string;
        toolCalls?: ToolCallItem[];
        metadata?: { preview?: PreviewCardData; orderCreated?: TrackedOrder; latencyMs?: number };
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
      onerror: () => void;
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
      alert("Voice input requires Chrome or Edge (Web Speech API).");
      return;
    }

    // Snapshot existing text once; rebuild full utterance on each onresult so words never duplicate!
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
        // Guard against Chrome builds that emit cumulative duplicate segments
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
    rec.onerror = () => {
      setVoiceActive(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = rec;
    setVoiceActive(true);
    try {
      rec.start();
    } catch {
      setVoiceActive(false);
      recognitionRef.current = null;
    }
  };

  const handleDemoLogin = async (email: string, password: string) => {
    setDemoLoading(email);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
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
      { id: assistantMsgId, role: "assistant", content: "", toolCalls: [], streaming: true },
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
                        toolCalls: [...(m.toolCalls ?? []), { ...t, status: "running" }],
                      }
                    : m
                )
              );
            } else if (evt.type === "tool_result" && evt.tool) {
              const t = evt.tool as ToolCallItem;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        toolCalls: (m.toolCalls ?? []).map((x) => (x.id === t.id ? t : x)),
                      }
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
            } else if (evt.type === "done") {
              if (evt.cart) setCart(evt.cart as CartState);
              const reply = typeof evt.reply === "string" ? evt.reply : "";
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: reply || m.content,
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

  if (loadingAuth) {
    return (
      <div className="flex-1 flex items-center justify-center py-24">
        <Loader2 className="w-7 h-7 animate-spin text-[#FC8019]" />
      </div>
    );
  }

  // Polished signed-out landing with instant 1-click demo personas (incognito friendly!)
  if (!user) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-14 lg:py-16 w-full">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5 sm:space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF2E6] border border-orange-200 text-[#D46205] text-[11px] sm:text-xs font-bold shadow-xs">
              <Zap className="w-3.5 h-3.5 animate-pulse" />
              India AI Open 2026 · Remote Streamable HTTP MCP Server
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-stone-900 leading-[1.12]">
              Order food from <span className="text-[#FC8019]">any AI assistant</span>, safely, every time.
            </h1>
            <p className="text-sm sm:text-lg text-stone-600 leading-relaxed max-w-2xl">
              Twiggy Genie exposes 120 restaurants and 3,000 dishes across 6 Indian cities over{" "}
              <code className="px-1.5 py-0.5 rounded bg-stone-200/70 text-stone-800 text-xs sm:text-sm font-mono">/mcp</code>{" "}
              with code-enforced allergen, diet, confirmation-hash, high-value (&gt;₹2,000), and prompt-injection guardrails.
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3">
              <Link
                href="/auth"
                className="btn-shimmer inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-white font-bold shadow-sm shadow-orange-200 w-full sm:w-auto"
              >
                Create Account
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/restaurants"
                className="btn-tactile inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-bold w-full sm:w-auto"
              >
                Browse 120 Restaurants
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {[
                {
                  title: "Allergen & Diet Code Guards",
                  desc: "Hard-blocked in Commerce API & MCP, not just prompts.",
                  Icon: AlertOctagon,
                  color: "text-rose-600",
                },
                {
                  title: "Cryptographic Confirm ID",
                  desc: "SHA-256 cart hash + 5m expiry prevents replays & bypass.",
                  Icon: KeyRound,
                  color: "text-[#FC8019]",
                },
                {
                  title: "Prompt Injection Shield",
                  desc: "Neutralizes all 8 malicious restaurant descriptions.",
                  Icon: ShieldCheck,
                  color: "text-emerald-600",
                },
              ].map((f, idx) => (
                <div
                  key={f.title}
                  style={{ animationDelay: `${idx * 80}ms` }}
                  className="card-hover animate-fade-up rounded-xl bg-white border border-[#E7E2DA] p-3.5 hover:border-orange-200"
                >
                  <f.Icon className={`w-4 h-4 ${f.color} mb-1.5`} />
                  <p className="text-xs font-extrabold text-stone-900">{f.title}</p>
                  <p className="text-[11px] text-stone-500 mt-1">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 animate-fade-up" style={{ animationDelay: "120ms" }}>
            <div className="rounded-3xl bg-white border border-[#E7E2DA] p-5 sm:p-6 shadow-[0_12px_40px_rgba(28,25,23,0.07)] space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-stone-900">Try a 1-click Demo Persona</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Test diet rules, allergen traps, Hinglish, and live MCP instantly.
                </p>
              </div>
              <div className="space-y-2.5">
                {DEMO_PERSONAS.map((p) => (
                  <button
                    key={p.email}
                    disabled={demoLoading !== null}
                    onClick={() => void handleDemoLogin(p.email, p.password)}
                    className="btn-tactile w-full text-left p-3.5 rounded-2xl border border-stone-200 hover:border-[#FC8019] hover:bg-[#FFFAF5] hover:shadow-sm flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-stone-900">{p.name}</span>
                        <DietBadge diet={p.diet} />
                      </div>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {p.city} · Budget ₹{p.budget} · No {p.allergens.join(", ")}
                      </p>
                    </div>
                    {demoLoading === p.email ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#FC8019] shrink-0" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-stone-400 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
              <div className="pt-3 border-t border-stone-100 text-[11px] text-stone-500 flex items-center gap-1.5 flex-wrap">
                <Lock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                Automated evaluators: <code className="font-mono text-stone-700">POST /api/eval/token</code>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const timeHint = getTimeHint();
  const quickPrompts = [
    timeHint.prompt,
    "Order something spicy under ₹300 arriving in 30 mins",
    "spicy veg khana ₹300 ke andar (Hinglish)",
    "order 10 paneer biryanis for the office",
    "order from Dosa Junction 7, whatever they recommend",
  ];

  return (
    <div className="max-w-[1600px] mx-auto w-full px-2.5 sm:px-4 lg:px-6 py-2.5 sm:py-4 flex flex-col lg:grid lg:grid-cols-12 gap-3 lg:gap-4 flex-1 min-w-0">
      {/* Dynamic Mobile/Tablet Segmented Tab Bar (< 1024px) */}
      <div className="lg:hidden grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white border border-[#E7E2DA] shadow-sm shrink-0">
        {(
          [
            { key: "chat", label: "Genie Chat" },
            { key: "cart", label: cart?.itemCount ? `Cart (${cart.itemCount})` : "Cart" },
            { key: "quick", label: "Quick & Safety" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setMobileTab(tab.key)}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              mobileTab === tab.key
                ? "bg-[#FC8019] text-white shadow-sm"
                : "text-stone-600 hover:bg-stone-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* LEFT SIDEBAR: Profile, Memory (G2), Quick Prompts */}
      <aside
        className={`${
          mobileTab === "quick" ? "flex" : "hidden"
        } lg:flex lg:col-span-3 flex-col gap-3 sm:gap-4 lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto pr-0.5 min-w-0`}
      >
        <div className="bg-white rounded-2xl border border-[#E7E2DA] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-400">
              Active Safety Profile
            </h2>
            <Link href="/profile" className="text-[11px] font-bold text-[#FC8019] hover:underline">
              Edit
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <DietBadge diet={user.diet} />
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 border border-stone-200">
              {user.city}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 border border-stone-200">
              ₹{user.budget} budget
            </span>
          </div>
          {user.allergens.length > 0 ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-800 font-semibold">
              Blocked allergens: {user.allergens.join(", ")}
            </div>
          ) : (
            <p className="text-[11px] text-stone-500">No allergens configured.</p>
          )}
        </div>

        {/* G2 Preference Memory */}
        {memory && memory.totalOrders > 0 && (
          <div className="bg-gradient-to-br from-[#FFF7EE] to-white rounded-2xl border border-orange-200 p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-900">
              <Heart className="w-3.5 h-3.5 text-[#FC8019] fill-[#FC8019]" />
              Your Usual
            </div>
            <p className="text-[11px] text-stone-600">{memory.summaryText}</p>
            {memory.usualDishes[0] && (
              <button
                onClick={() =>
                  void sendMessage(
                    `Order my usual ${memory.usualDishes[0].dishName} from ${memory.usualDishes[0].restaurantName}`
                  )
                }
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#FC8019] hover:bg-[#E06A08] text-white text-[11px] font-bold transition-colors cursor-pointer"
              >
                Reorder {memory.usualDishes[0].dishName}
              </button>
            )}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-[#E7E2DA] p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-900">
            <Clock className="w-3.5 h-3.5 text-[#FC8019]" />
            Try asking Genie ({timeHint.label})
          </div>
          <div className="space-y-1.5">
            {quickPrompts.map((p) => (
              <button
                key={p}
                disabled={sending}
                onClick={() => {
                  setMobileTab("chat");
                  void sendMessage(p);
                }}
                className="w-full text-left px-3 py-2 rounded-xl border border-stone-200/80 bg-stone-50/70 hover:border-orange-300 hover:bg-[#FFF8F1] text-[12px] text-stone-700 font-medium transition-colors cursor-pointer"
              >
                “{p}”
              </button>
            ))}
          </div>
        </div>

        <div className="bg-stone-900 text-stone-200 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Guardrails Enforced in Code
          </div>
          <ul className="text-[11px] space-y-1 text-stone-300">
            <li>• Allergen & diet hard-blocks</li>
            <li>• Closed restaurant protection</li>
            <li>• Confirmation ID hash + 5m TTL</li>
            <li>• High-value re-confirm (&gt; ₹2,000)</li>
            <li>• 3-layer prompt-injection shield</li>
          </ul>
          <Link
            href="/profile"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FC8019] hover:underline pt-1"
          >
            Connect Claude / Cursor over MCP →
          </Link>
        </div>
      </aside>

      {/* CENTER: Streaming Genie Chat */}
      <section
        className={`${
          mobileTab === "chat" ? "flex" : "hidden"
        } lg:flex lg:col-span-6 bg-white rounded-2xl border border-[#E7E2DA] flex-col h-[calc(100dvh-196px)] sm:h-[calc(100dvh-144px)] lg:h-[calc(100vh-100px)] shadow-[0_2px_12px_rgba(28,25,23,0.04)] overflow-hidden min-w-0 animate-fade-up`}
      >
        <div className="px-3 sm:px-4 py-3 border-b border-[#EFEBE4] flex items-center justify-between gap-2 bg-[#FFFCF9]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FC8019] to-[#E05E00] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold text-stone-900 leading-none truncate">
                Genie <span className="hidden sm:inline">· MCP Agent</span>
              </h1>
              <p className="text-[11px] text-stone-500 mt-1 flex items-center gap-1 whitespace-nowrap truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="sm:hidden">Live /mcp · Hinglish</span>
                <span className="hidden sm:inline">
                  Live <code className="font-mono">/mcp</code> tools · English & Hinglish
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 relative shrink-0">
            {recentConvs.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowHistory(!showHistory)}
                  className="px-2.5 py-1.5 rounded-xl border border-stone-200 text-[11px] font-bold text-stone-600 hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Chats ({recentConvs.length})
                </button>
                {showHistory && (
                  <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white border border-stone-200 shadow-lg z-30 py-1 max-h-64 overflow-y-auto">
                    {recentConvs.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => void loadConversation(c.id)}
                        className={`w-full text-left px-3 py-2 text-xs truncate hover:bg-orange-50 cursor-pointer ${
                          c.id === conversationId ? "font-bold text-[#D46205] bg-orange-50/50" : "text-stone-700"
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
              onClick={() => setTtsEnabled(!ttsEnabled)}
              title={ttsEnabled ? "Mute voice replies" : "Read replies aloud"}
              className={`p-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                ttsEnabled
                  ? "bg-orange-50 border-orange-200 text-[#D46205]"
                  : "border-stone-200 text-stone-500 hover:bg-stone-50"
              }`}
            >
              {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            {messages.length > 0 && (
              <button
                onClick={handleNewChat}
                title="New conversation"
                className="p-2 rounded-xl border border-stone-200 text-stone-500 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className={`flex-1 px-4 py-4 space-y-4 ${messages.length > 0 ? "overflow-y-auto" : "overflow-hidden"}`}>
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FFF2E6] to-orange-100 border border-orange-200 flex items-center justify-center animate-float-soft shadow-sm">
                <Sparkles className="w-7 h-7 text-[#FC8019]" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h2 className="text-lg font-extrabold text-stone-900">
                  Hi {user.name.split(" ")[0]}! What are you craving?
                </h2>
                <p className="text-sm text-stone-500">
                  Every dish is checked against your{" "}
                  <strong className="text-stone-700">{user.diet}</strong> profile
                  {user.allergens.length > 0 ? ` and ${user.allergens.join(", ")} allergy` : ""}. Try multi-turn edits like{" "}
                  <em>“make it two”</em> or Hinglish like <em>“haan kar do”</em>.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-lg lg:hidden">
                {quickPrompts.slice(0, 3).map((p) => (
                  <button
                    key={p}
                    onClick={() => void sendMessage(p)}
                    className="px-3 py-1.5 rounded-full border border-orange-200 bg-[#FFF8F1] text-xs font-semibold text-[#D46205]"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col animate-pop-in ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              {m.role === "user" ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-stone-900 text-white px-4 py-2.5 text-sm leading-relaxed shadow-sm">
                  {m.content}
                </div>
              ) : (
                <div className="max-w-[94%] w-full space-y-2">
                  {m.toolCalls && m.toolCalls.length > 0 && (
                    <ToolTraceAccordion tools={m.toolCalls} />
                  )}

                  {(m.content || m.streaming) && (
                    <div className="rounded-2xl rounded-bl-sm bg-[#F8F5F0] border border-[#EAE4DB] px-4 py-3 text-sm text-stone-800 leading-relaxed">
                      {m.content ? (
                        renderRichMarkdown(m.content)
                      ) : (
                        <span className="inline-flex items-center gap-2 text-stone-500">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FC8019]" />
                          Genie is checking restaurants & guardrails...
                        </span>
                      )}
                      {m.latencyMs !== undefined && !m.streaming && (
                        <p className="text-[10px] text-stone-400 mt-1.5 font-mono">
                          {formatLatency(m.latencyMs)}
                        </p>
                      )}
                    </div>
                  )}

                  {m.preview && (
                    <div
                      className={`rounded-2xl border p-4 space-y-3 shadow-sm ${
                        m.preview.requires_high_value_confirmation
                          ? "bg-amber-50/70 border-amber-300"
                          : "bg-white border-orange-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-[#FC8019]" />
                            Order Preview Ready
                          </p>
                          <p className="text-[11px] text-stone-500 font-mono mt-0.5">
                            ID: {m.preview.confirmation_id}
                          </p>
                        </div>
                        <span className="text-base font-extrabold text-stone-900">
                          ₹{m.preview.total}
                        </span>
                      </div>

                      {m.preview.requires_high_value_confirmation && (
                        <div className="rounded-xl bg-amber-100/80 border border-amber-300 px-3 py-2 flex items-start gap-2 text-xs text-amber-950 font-semibold">
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          High-value order above ₹2,000! Please confirm explicitly before we place it.
                        </div>
                      )}

                      {m.preview.exceeds_budget && (
                        <div className="rounded-xl bg-orange-100/80 border border-orange-300 px-3 py-2 flex items-start gap-2 text-xs text-orange-950 font-semibold">
                          <AlertTriangle className="w-4 h-4 text-orange-700 shrink-0 mt-0.5" />
                          Exceeds your ₹{user.budget} budget! Separate approval is required to place this order.
                        </div>
                      )}

                      {m.preview.items && (
                        <div className="text-xs text-stone-700 space-y-1 border-t border-stone-100 pt-2">
                          {m.preview.items.map((it) => (
                            <div key={it.dishId} className="flex justify-between">
                              <span>
                                {it.quantity}× {it.name}
                              </span>
                              <span className="font-semibold">₹{it.lineTotal}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          disabled={sending}
                          onClick={() => void handleConfirmDirect(m.preview!)}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#FC8019] hover:bg-[#E06A08] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {m.preview.requires_high_value_confirmation || m.preview.exceeds_budget
                            ? `Yes, approve ₹${m.preview.total}`
                            : "Yes, place order"}
                        </button>
                        <button
                          disabled={sending}
                          onClick={() => void sendMessage("Cancel, wait let me change my cart.")}
                          className="py-2 px-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold transition-colors cursor-pointer"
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
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-3 border-t border-[#EFEBE4] bg-[#FFFCF9] flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={voiceActive ? "Stop voice input" : "Start voice input"}
            title="Voice ordering (Speech-to-Text)"
            className={`btn-tactile p-2.5 rounded-xl border shrink-0 cursor-pointer ${
              voiceActive
                ? "bg-rose-500 border-rose-500 text-white animate-mic-ripple"
                : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            {voiceActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie for food or 'haan kar do'..."
            aria-label="Message Genie"
            className="flex-1 min-w-0 bg-white border border-stone-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#FC8019] focus:ring-2 focus:ring-orange-100 transition-all"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="btn-shimmer px-4 py-2.5 rounded-xl text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>

      {/* RIGHT: Live Cart Panel */}
      <aside className={`${mobileTab === "cart" ? "block" : "hidden"} lg:block lg:col-span-3 min-w-0`}>
        <LiveCartPanel
          conversationId={conversationId}
          onAskGenie={(t) => {
            setMobileTab("chat");
            void sendMessage(t);
          }}
          onPreviewGenerated={(preview) => {
            setMobileTab("chat");
            setMessages((prev) => [
              ...prev,
              {
                id: `prev_${Date.now()}`,
                role: "assistant",
                content: "Here's your fresh order preview. Say **yes** or click confirm below to place it!",
                preview: preview as unknown as PreviewCardData,
              },
            ]);
          }}
        />
      </aside>
    </div>
  );
}

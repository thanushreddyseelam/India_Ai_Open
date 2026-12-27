import Link from "next/link";
import { ArrowLeft, Store } from "lucide-react";
import { GenieLogo } from "@/components/GenieLogo";

export default function NotFound() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16">
      <div className="glass-card rounded-[var(--radius-xl)] max-w-md w-full p-8 text-center space-y-5">
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-3xl bg-[#130B26] border border-[#7C3AED]/45 flex items-center justify-center shadow-[var(--shadow-glow)]">
            <GenieLogo variant="icon" size={56} />
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent-text)]">
            404 · Kitchen Not Found
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--ink)]">
            This table isn&apos;t on our menu
          </h1>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            The page you&apos;re looking for doesn&apos;t exist or moved. Ask Genie for a fresh dish or
            browse open kitchens near you.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Link
            href="/"
            className="btn-primary flex-1 py-3 px-4 min-h-[44px] text-sm inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Genie
          </Link>
          <Link
            href="/restaurants"
            className="btn-secondary flex-1 py-3 px-4 min-h-[44px] text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <Store className="w-4 h-4" />
            Explore Food
          </Link>
        </div>
      </div>
    </div>
  );
}

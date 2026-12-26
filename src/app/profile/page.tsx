import { ProfileClient } from "@/components/ProfileClient";

export default function ProfilePage() {
  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
          Safety Profile &amp; MCP Access
        </h1>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          Configure your dietary preferences, blocked allergens, budget, and external AI assistant tokens.
        </p>
      </div>
      <ProfileClient />
    </div>
  );
}

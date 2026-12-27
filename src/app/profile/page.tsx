import { ProfileClient } from "@/components/ProfileClient";

export default function ProfilePage() {
  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
          Account &amp; Food Safety
        </h1>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          Set your diet, blocked allergens, delivery address, and default meal budget.
        </p>
      </div>
      <ProfileClient />
    </div>
  );
}

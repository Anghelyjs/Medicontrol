import { requireUser } from "@/lib/auth";
import { InAppReminders } from "@/components/in-app-reminders";
import { BottomNav } from "@/components/bottom-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <InAppReminders />
      <main className="flex-1 px-4 pb-28 pt-5">{children}</main>
      <BottomNav />
    </div>
  );
}

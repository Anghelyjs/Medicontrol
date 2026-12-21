import { requireUser } from "@/lib/auth";
import { InAppReminders } from "@/components/in-app-reminders";
import { BottomNav } from "@/components/bottom-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col lg:max-w-none">
      <InAppReminders />
      <main className="flex-1 px-4 pb-28 pt-5 lg:ml-64 lg:px-10 lg:pb-12 lg:pt-8 [&>*]:lg:mx-auto [&>*]:lg:max-w-3xl">{children}</main>
      <BottomNav />
    </div>
  );
}

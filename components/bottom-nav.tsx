"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCalendar, IconChart, IconClock, IconCog, IconPill, IconPlus } from "./icons";

const left = [
  { href: "/hoy", label: "Hoy", Icon: IconClock },
  { href: "/medicamentos", label: "Tratamientos", Icon: IconPill },
];
const right = [
  { href: "/calendario", label: "Calendario", Icon: IconCalendar },
  { href: "/historial", label: "Historial", Icon: IconChart },
  { href: "/ajustes", label: "Ajustes", Icon: IconCog },
];

export function BottomNav() {
  const path = usePathname();
  const Tab = ({ href, label, Icon }: (typeof left)[number]) => {
    const active = path === href || (href !== "/hoy" && path.startsWith(href) && !path.startsWith("/medicamentos/nuevo"));
    return (
      <li>
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition lg:flex-row lg:gap-3 lg:rounded-xl lg:px-3 lg:py-1.5 lg:text-sm lg:hover:bg-slate-100 ${active ? "text-teal-700" : "text-slate-500"}`}
        >
          <span className={`flex h-8 w-11 items-center justify-center rounded-full transition ${active ? "bg-teal-100" : ""}`}><Icon /></span>
          {label}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:w-64 lg:border-r lg:border-t-0 lg:bg-white lg:p-4 lg:pb-4">
      <ul className="mx-auto grid max-w-md grid-cols-6 items-end lg:flex lg:max-w-none lg:flex-col lg:items-stretch lg:gap-1">
        <li className="hidden px-3 pb-4 pt-2 text-lg font-bold text-teal-700 lg:block">💊 Medicontrol</li>
        {left.map((t) => <Tab key={t.href} {...t} />)}
        <li className="flex justify-center lg:order-last lg:mt-3">
          <Link
            href="/medicamentos/nuevo"
            aria-label="Agregar medicamento"
            className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-teal-600 text-white shadow-lg shadow-teal-600/40 ring-4 ring-white transition active:scale-95 lg:mt-0 lg:h-auto lg:w-full lg:gap-2 lg:rounded-xl lg:py-2.5 lg:text-sm lg:font-semibold lg:shadow-none lg:ring-0"
          >
            <IconPlus /><span className="hidden lg:inline">Agregar medicamento</span>
          </Link>
        </li>
        {right.map((t) => <Tab key={t.href} {...t} />)}
      </ul>
    </nav>
  );
}

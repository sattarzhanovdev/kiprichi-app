"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";

import { api, tokens } from "@/lib/api";

import { setToastFn } from "./ui";

type Staff = { id: string; name: string; role: string; permissions: string[] };

const NAV: { group: string; items: { href: string; label: string; perm?: string; badge?: string }[] }[] = [
  { group: "", items: [{ href: "/", label: "Дашборд" }] },
  {
    group: "Очереди",
    items: [
      { href: "/moderation", label: "Модерация", perm: "moderation", badge: "queue_listings" },
      { href: "/roles", label: "Заявки на роли", perm: "roles", badge: "queue_roles" },
      { href: "/complaints", label: "Жалобы", perm: "complaints", badge: "queue_complaints" },
      { href: "/quest-reviews", label: "Проверка заданий", perm: "quests", badge: "queue_quests" },
    ],
  },
  {
    group: "Пользователи",
    items: [
      { href: "/users", label: "Пользователи", perm: "users" },
      { href: "/organizations", label: "Организации", perm: "users" },
    ],
  },
  {
    group: "Деньги и бонусы",
    items: [
      { href: "/finance", label: "Заказы и платежи", perm: "finance" },
      { href: "/promotions", label: "Продвижение", perm: "finance" },
      { href: "/plans", label: "Тарифы и услуги", perm: "plans" },
      { href: "/ledger", label: "Журнал кирпичей", perm: "ledger" },
      { href: "/quests", label: "Задания и награды", perm: "quests" },
    ],
  },
  {
    group: "Контент",
    items: [
      { href: "/dictionaries", label: "Справочники", perm: "dictionaries" },
      { href: "/content", label: "Контент приложения", perm: "content" },
      { href: "/notifications", label: "Уведомления", perm: "notifications" },
    ],
  },
  {
    group: "Система",
    items: [
      { href: "/config", label: "Конфигурация", perm: "*" },
      { href: "/staff", label: "Сотрудники", perm: "*" },
      { href: "/audit", label: "Аудит", perm: "*" },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: "Суперадмин", SENIOR_MODERATOR: "Старший модератор", MODERATOR: "Модератор", FINANCE: "Финансист", CONTENT: "Контент-менеджер", SUPPORT: "Поддержка",
};

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [staff, setStaff] = useState<Staff | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setToastFn((t) => {
      setToast(t);
      setTimeout(() => setToast(null), 3500);
    });
    if (!tokens.access) {
      router.replace("/login");
      return;
    }
    api<Staff>("/me/").then(setStaff).catch(() => router.replace("/login"));
  }, [router]);

  useEffect(() => {
    if (!staff) return;
    const load = () => api("/dashboard/").then(setCounts).catch(() => {});
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [staff, path]);

  if (!staff) return <div className="flex h-screen items-center justify-center"><span className="h-6 w-6 animate-spin rounded-full border-2 border-ember border-t-transparent" /></div>;
  const can = (p?: string) => !p || staff.permissions.includes("*") || staff.permissions.includes(p);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-fog bg-paper">
        <div className="flex h-16 items-center gap-2 px-6">
          <div className="h-6 w-6 rounded-md bg-ember" />
          <span className="text-lg font-semibold">Кирпичи</span>
          <span className="ml-1 rounded-tag bg-fog px-1.5 py-0.5 text-[10px] font-semibold text-graphite">ADMIN</span>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-6">
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(i.perm));
            if (!items.length) return null;
            return (
              <div key={g.group} className="mt-4">
                {g.group ? <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-steel">{g.group}</div> : null}
                {items.map((i) => {
                  const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
                  const badge = i.badge ? counts[i.badge] : 0;
                  return (
                    <Link key={i.href} href={i.href} className={`relative flex h-9 items-center rounded-card px-3 text-sm ${active ? "bg-fog font-medium text-ink" : "text-graphite hover:bg-fog hover:text-ink"}`}>
                      {active ? <span className="absolute left-0 top-2 h-5 w-0.5 rounded bg-ember" /> : null}
                      <span className="flex-1">{i.label}</span>
                      {badge ? <span className="min-w-5 rounded-full bg-ember px-1.5 text-center text-[11px] font-semibold leading-5 text-paper">{badge}</span> : null}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-fog p-4">
          <div className="text-sm font-medium">{staff.name || "Сотрудник"}</div>
          <div className="text-xs text-pewter">{ROLE_LABEL[staff.role] || staff.role}</div>
          <button className="mt-2 text-xs font-medium text-graphite hover:text-ink" onClick={() => { tokens.clear(); router.replace("/login"); }}>Выйти</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-paper px-10 py-8">{children}</main>
      {toast ? <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-card bg-carbon px-4 py-3 text-sm font-medium text-paper shadow-lg">{toast}</div> : null}
    </div>
  );
}

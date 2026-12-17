"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";

import { api, tokens } from "@/lib/api";

import { Icon } from "./Icons";
import { setToastFn } from "./ui";

type Staff = { id: string; name: string; role: string; permissions: string[] };
type Item = { href: string; label: string; icon: string; perm?: string; badge?: string };

const NAV: { group: string; items: Item[] }[] = [
  { group: "", items: [{ href: "/", label: "Рабочий стол", icon: "dashboard" }] },
  {
    group: "Каталог",
    items: [
      { href: "/map", label: "Карта объектов", icon: "map", perm: "moderation" },
      { href: "/listings", label: "Объявления", icon: "building", perm: "moderation" },
      { href: "/reels", label: "Reels", icon: "play", perm: "moderation" },
      { href: "/leads", label: "Лиды и сделки", icon: "funnel", perm: "users" },
    ],
  },
  {
    group: "Очереди",
    items: [
      { href: "/moderation", label: "Модерация", icon: "shield", perm: "moderation", badge: "queue_listings" },
      { href: "/roles", label: "Заявки на роли", icon: "badge", perm: "roles", badge: "queue_roles" },
      { href: "/complaints", label: "Жалобы", icon: "flag", perm: "complaints", badge: "queue_complaints" },
      { href: "/quest-reviews", label: "Проверка заданий", icon: "check", perm: "quests", badge: "queue_quests" },
    ],
  },
  {
    group: "Клиенты",
    items: [
      { href: "/users", label: "Пользователи", icon: "users", perm: "users" },
      { href: "/organizations", label: "Организации", icon: "briefcase", perm: "users" },
    ],
  },
  {
    group: "Деньги и бонусы",
    items: [
      { href: "/finance", label: "Заказы и платежи", icon: "wallet", perm: "finance" },
      { href: "/promotions", label: "Продвижение", icon: "megaphone", perm: "finance" },
      { href: "/plans", label: "Тарифы и услуги", icon: "layers", perm: "plans" },
      { href: "/ledger", label: "Журнал кирпичей", icon: "bricks", perm: "ledger" },
      { href: "/quests", label: "Задания и награды", icon: "gift", perm: "quests" },
    ],
  },
  {
    group: "Контент",
    items: [
      { href: "/dictionaries", label: "Справочники", icon: "book", perm: "dictionaries" },
      { href: "/content", label: "Контент приложения", icon: "layout", perm: "content" },
      { href: "/notifications", label: "Уведомления", icon: "bell", perm: "notifications" },
    ],
  },
  {
    group: "Система",
    items: [
      { href: "/config", label: "Настройки платформы", icon: "settings", perm: "*" },
      { href: "/staff", label: "Сотрудники", icon: "userCog", perm: "*" },
      { href: "/audit", label: "Журнал действий", icon: "history", perm: "*" },
    ],
  },
];

const QUEUES: [string, string, string][] = [
  ["queue_listings", "Объявления ждут проверки", "/moderation"],
  ["queue_reels", "Reels ждут проверки", "/moderation?tab=reels"],
  ["queue_roles", "Заявки на роли", "/roles"],
  ["queue_complaints", "Открытые жалобы", "/complaints"],
  ["queue_quests", "Задания на проверке", "/quest-reviews"],
];

const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: "Суперадмин", SENIOR_MODERATOR: "Старший модератор", MODERATOR: "Модератор", FINANCE: "Финансист", CONTENT: "Контент-менеджер", SUPPORT: "Поддержка",
};

const isActive = (href: string, path: string) => (href === "/" ? path === "/" : path.startsWith(href));

/** Глобальный поиск: объявления и пользователи. */
function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<{ listings: any[]; users: any[] } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setRes(null);
      return;
    }
    const t = setTimeout(async () => {
      const [l, u] = await Promise.all([
        api<any>("/listings/", { params: { q, page_size: 5 } }).catch(() => ({ results: [] })),
        api<any>("/users/", { params: { q, page_size: 5 } }).catch(() => ({ results: [] })),
      ]);
      setRes({ listings: l.results || [], users: u.results || [] });
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const h = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <div ref={box} className="relative w-[380px]">
      <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-steel" />
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        placeholder="Поиск объявлений и людей"
        className="h-9 w-full rounded-[10px] border border-transparent bg-[#ebe6df]/70 pl-9 pr-3 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-150 placeholder:text-steel hover:bg-[#ebe6df] focus:border-ember focus:bg-paper focus:shadow-[0_0_0_3px_rgba(233,137,54,0.16)]" />
      {open && res ? (
        <div className="absolute left-0 right-0 top-11 z-50 animate-pop overflow-hidden rounded-2xl border border-line-soft bg-paper/95 py-1.5 shadow-pop backdrop-blur-xl">
          {!res.listings.length && !res.users.length ? <div className="px-4 py-5 text-center text-sm text-steel">Ничего не найдено</div> : null}
          {res.listings.length ? <div className="px-4 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-steel">Объявления</div> : null}
          {res.listings.map((l) => (
            <button key={l.id} onClick={() => go(`/listings/${l.id}`)} className="mx-1.5 flex w-[calc(100%-12px)] items-center gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-fog">
              <div className="h-8 w-10 shrink-0 overflow-hidden rounded-md bg-fog">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.cover ? <img src={l.cover} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="min-w-0"><div className="truncate text-sm font-medium">{l.title}</div><div className="truncate text-xs text-pewter">{[l.district, l.address].filter(Boolean).join(", ")}</div></div>
            </button>
          ))}
          {res.users.length ? <div className="px-4 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-steel">Пользователи</div> : null}
          {res.users.map((u) => (
            <button key={u.id} onClick={() => go(`/users/${u.id}`)} className="mx-1.5 flex w-[calc(100%-12px)] items-center gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-fog">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ember-soft text-xs font-semibold text-ember-ink">{(u.name || "?")[0]}</div>
              <div className="min-w-0"><div className="truncate text-sm font-medium">{u.name || "Без имени"}</div><div className="text-xs text-pewter">{u.phone}</div></div>
            </button>
          ))}
          <div className="mx-3 my-1 h-px bg-hairline" />
          <button onClick={() => go(`/listings?q=${encodeURIComponent(q)}`)} className="mx-1.5 w-[calc(100%-12px)] rounded-[10px] px-2.5 py-2 text-left text-sm font-medium text-ember-ink transition-colors hover:bg-ember-tint">Все объявления по запросу «{q}»</button>
        </div>
      ) : null}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [staff, setStaff] = useState<Staff | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    setToastFn((t) => {
      setToast(t);
      setTimeout(() => setToast(null), 3500);
    });
    setCollapsed(localStorage.getItem("adm_nav_collapsed") === "1");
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

  useEffect(() => {
    setBell(false);
    setMenu(false);
  }, [path]);

  if (!staff) return <div className="flex h-screen items-center justify-center bg-canvas"><span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-ember" /></div>;
  const can = (p?: string) => !p || staff.permissions.includes("*") || staff.permissions.includes(p);
  const current = NAV.flatMap((g) => g.items).filter((i) => isActive(i.href, path)).sort((a, b) => b.href.length - a.href.length)[0];
  const queues = QUEUES.filter(([k]) => counts[k]);
  const queueTotal = queues.reduce((s, [k]) => s + (counts[k] || 0), 0);
  const toggle = () => {
    localStorage.setItem("adm_nav_collapsed", collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  };

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-line-soft bg-[#faf8f5]/90 backdrop-blur-xl transition-[width] duration-300 ease-[var(--ease-apple)] ${collapsed ? "w-[68px]" : "w-[248px]"}`}>
        <div className={`flex h-14 items-center gap-2.5 ${collapsed ? "justify-center" : "px-5"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${process.env.NEXT_PUBLIC_ADMIN_PATH || ""}/brick.png`} alt="Кирпичи" width={32} height={32} className="h-8 w-8 shrink-0 object-contain" />
          {!collapsed ? <div className="leading-tight"><div className="text-[15px] font-semibold text-ink">Кирпичи</div><div className="text-[11px] text-steel">Панель управления</div></div> : null}
        </div>
        <nav className="kp-scroll flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(i.perm));
            if (!items.length) return null;
            return (
              <div key={g.group || "main"} className="mt-4 first:mt-2">
                {g.group && !collapsed ? <div className="px-2.5 pb-1 text-[11px] font-medium text-steel">{g.group}</div> : null}
                {g.group && collapsed ? <div className="mx-2 mb-2 h-px bg-line-soft" /> : null}
                {items.map((i) => {
                  const active = current?.href === i.href;
                  const badge = i.badge ? counts[i.badge] : 0;
                  return (
                    <Link key={i.href} href={i.href} title={collapsed ? i.label : undefined}
                      className={`group relative mb-px flex h-8 items-center gap-2.5 rounded-lg text-[13.5px] transition-colors duration-150 ${collapsed ? "justify-center" : "px-2.5"} ${active ? "bg-ember-tint font-medium text-ink" : "text-graphite hover:bg-[#efebe5] hover:text-ink"}`}>
                      <Icon name={i.icon} size={17} className={active ? "text-ember" : "text-steel transition-colors group-hover:text-graphite"} />
                      {!collapsed ? <span className="flex-1 truncate">{i.label}</span> : null}
                      {badge ? (
                        <span className={`tabular rounded-full text-center text-[11px] font-semibold ${active ? "bg-ember text-white" : "bg-[#e9e3db] text-graphite"} ${collapsed ? "absolute -right-0.5 -top-0.5 min-w-4 px-1 leading-4" : "min-w-5 px-1.5 leading-5"}`}>{badge}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <button onClick={toggle} className={`flex h-12 items-center gap-2.5 border-t border-line-soft text-[13px] text-steel transition-colors hover:text-ink ${collapsed ? "justify-center" : "px-5"}`}>
          <Icon name={collapsed ? "chevronRight" : "chevronLeft"} size={15} />
          {!collapsed ? "Свернуть меню" : null}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line-soft/80 bg-canvas/80 px-8 backdrop-blur-xl backdrop-saturate-150">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[13px] text-steel">
              <span>Кирпичи</span><Icon name="chevronRight" size={11} /><span className="font-medium text-ink">{current?.label || "Раздел"}</span>
            </div>
          </div>
          <GlobalSearch />
          <div className="relative">
            <button onClick={() => setBell(!bell)} className={`relative flex h-9 w-9 items-center justify-center rounded-[10px] text-graphite transition-colors hover:bg-[#ebe6df] hover:text-ink ${bell ? "bg-[#ebe6df] text-ink" : ""}`} title="Очереди">
              <Icon name="bell" size={18} />
              {queueTotal ? <span className="tabular absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-ember px-1 text-center text-[10px] font-semibold leading-[18px] text-white ring-2 ring-canvas">{queueTotal}</span> : null}
            </button>
            {bell ? (
              <div className="absolute right-0 top-11 z-50 w-80 animate-pop overflow-hidden rounded-2xl border border-line-soft bg-paper/95 py-1.5 shadow-pop backdrop-blur-xl">
                <div className="px-4 pb-2 pt-2 text-[13px] font-semibold">Требуют внимания</div>
                {queues.length ? queues.map(([k, label, href]) => (
                  <Link key={k} href={href} className="mx-1.5 flex items-center justify-between rounded-[10px] px-2.5 py-2 text-sm transition-colors hover:bg-fog">
                    <span>{label}</span><span className="tabular rounded-full bg-ember-tint px-2 text-xs font-semibold leading-5 text-ember-ink">{counts[k]}</span>
                  </Link>
                )) : <div className="px-4 py-6 text-center text-sm text-steel">Все очереди разобраны</div>}
              </div>
            ) : null}
          </div>
          <div className="relative">
            <button onClick={() => setMenu(!menu)} className={`flex items-center gap-2.5 rounded-[10px] py-1 pl-1 pr-2.5 transition-colors hover:bg-[#ebe6df] ${menu ? "bg-[#ebe6df]" : ""}`}>
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-carbon text-[13px] font-semibold text-white">{(staff.name || "С")[0]}</div>
              <div className="text-left leading-tight">
                <div className="text-[13px] font-medium">{staff.name || "Сотрудник"}</div>
                <div className="text-[11px] text-steel">{ROLE_LABEL[staff.role] || staff.role}</div>
              </div>
            </button>
            {menu ? (
              <div className="absolute right-0 top-12 z-50 w-52 animate-pop overflow-hidden rounded-2xl border border-line-soft bg-paper/95 p-1.5 shadow-pop backdrop-blur-xl">
                <button className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-sm text-danger transition-colors hover:bg-danger-tint" onClick={() => { tokens.clear(); router.replace("/login"); }}>
                  <Icon name="logout" size={16} />Выйти
                </button>
              </div>
            ) : null}
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 px-8 py-7">{children}</main>
      </div>
      {toast ? <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 animate-rise rounded-full bg-carbon/90 px-5 py-2.5 text-sm font-medium text-white shadow-pop backdrop-blur-xl">{toast}</div> : null}
    </div>
  );
}

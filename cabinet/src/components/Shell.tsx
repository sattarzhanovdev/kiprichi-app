"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, ReactNode, useContext, useEffect, useState } from "react";

import { api, session } from "@/lib/api";
import { Cabinet, chooseCabinet, loadCabinets } from "@/lib/cabinets";
import { ORG_ROLE } from "@/lib/hooks";

import { Icon } from "./Icons";
import { setToastFn } from "./ui";

type Me = { id: string; name: string; phone: string; avatar_url?: string | null };
type Ctx = { me: Me; cabinet: Cabinet; isOrg: boolean; role: string; can: (perm: "billing" | "team") => boolean };

const CabCtx = createContext<Ctx | null>(null);
export const useCab = () => useContext(CabCtx)!;

const NAV: { group: string; items: { href: string; label: string; icon: string; org?: boolean }[] }[] = [
  { group: "", items: [{ href: "/", label: "Дашборд", icon: "dashboard" }] },
  {
    group: "CRM",
    items: [
      { href: "/objects", label: "Объекты", icon: "building" },
      { href: "/clients", label: "Клиенты", icon: "users" },
      { href: "/leads", label: "Сделки", icon: "kanban" },
      { href: "/tasks", label: "Задачи", icon: "calendar" },
    ],
  },
  {
    group: "Биржа контактов",
    items: [
      { href: "/exchange", label: "Каталог баз", icon: "exchange" },
      { href: "/exchange/mine", label: "Мои подборки", icon: "send" },
      { href: "/exchange/deals", label: "Покупки и продажи", icon: "list" },
      { href: "/exchange/wallet", label: "Баланс", icon: "wallet" },
    ],
  },
  {
    group: "Настройки",
    items: [
      { href: "/team", label: "Команда", icon: "userCog", org: true },
      { href: "/profile", label: "Профиль специалиста", icon: "user" },
    ],
  },
];

const isActive = (href: string, path: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [cabinets, setCabinets] = useState<Cabinet[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    setToastFn((t) => {
      setToast(t);
      setTimeout(() => setToast(null), 3500);
    });
    if (!session.access) {
      router.replace("/login");
      return;
    }
    Promise.all([api<Me>("/me/", { personal: true }), loadCabinets()])
      .then(([me, list]) => {
        const cabinet = list.find((c) => c.workspace_id === session.workspace);
        if (!cabinet) return router.replace("/login");
        setCabinets(list);
        const role = cabinet.role || "OWNER";
        const isOrg = cabinet.key.startsWith("org:");
        setCtx({ me, cabinet, isOrg, role, can: (perm) => !isOrg || role === "OWNER" || (perm === "team" && role === "MANAGER") });
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  useEffect(() => setMenu(false), [path]);

  if (!ctx) return <div className="flex h-screen items-center justify-center bg-[#f0f2f5]"><span className="h-6 w-6 animate-spin rounded-full border-2 border-ember border-t-transparent" /></div>;
  const current = NAV.flatMap((g) => g.items).filter((i) => isActive(i.href, path)).sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <CabCtx.Provider value={ctx}>
      <div className="flex min-h-screen bg-[#f0f2f5]">
        <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-[#1d2330] text-[#c5cad5]">
          <div className="flex h-14 items-center gap-2.5 border-b border-white/5 px-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/brick.png`} alt="Кирпичи" width={32} height={32} className="h-8 w-8 shrink-0 object-contain" />
            <div className="leading-tight"><div className="text-[15px] font-semibold text-white">Кирпичи</div><div className="text-[10px] uppercase tracking-wider text-[#7d8597]">Кабинет</div></div>
          </div>
          <nav className="kp-scroll flex-1 overflow-y-auto px-2.5 pb-4">
            {NAV.map((g) => {
              const items = g.items.filter((i) => !i.org || ctx.isOrg);
              return (
                <div key={g.group || "main"} className="mt-3">
                  {g.group ? <div className="px-3 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6b7386]">{g.group}</div> : null}
                  {items.map((i) => {
                    const active = current?.href === i.href;
                    return (
                      <Link key={i.href} href={i.href}
                        className={`group relative mb-0.5 flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] transition-colors ${active ? "bg-white/10 font-medium text-white" : "hover:bg-white/5 hover:text-white"}`}>
                        {active ? <span className="absolute -left-2.5 top-1.5 h-6 w-1 rounded-r bg-ember" /> : null}
                        <Icon name={i.icon} size={18} className={active ? "text-ember" : "text-[#8a93a6] group-hover:text-white"} />
                        <span className="flex-1 truncate">{i.label}</span>
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex h-14 items-center gap-4 border-b border-[#e3e6ec] bg-white px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-pewter">
              <span className="truncate">{ctx.cabinet.title}</span><Icon name="chevronRight" size={12} /><span className="font-medium text-ink">{current?.label || "Раздел"}</span>
            </div>
            <div className="relative">
              <button onClick={() => setMenu(!menu)} className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-fog">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1d2330] text-sm font-semibold text-white">{(ctx.me.name || "К")[0]}</div>
                <div className="text-left leading-tight">
                  <div className="text-[13px] font-medium">{ctx.me.name || ctx.me.phone}</div>
                  <div className="text-[11px] text-pewter">{ctx.isOrg ? ORG_ROLE[ctx.role] || ctx.role : "Частный риелтор"}</div>
                </div>
              </button>
              {menu ? (
                <div className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-xl border border-[#e3e6ec] bg-white py-1 shadow-xl">
                  {cabinets.length > 1 ? <div className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-steel">Кабинеты</div> : null}
                  {cabinets.length > 1 ? cabinets.map((c) => (
                    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- полная перезагрузка сбрасывает данные прошлого кабинета
                    <button key={c.key} onClick={async () => { await chooseCabinet(c); location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/`); }}
                      className={`flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-fog ${c.key === ctx.cabinet.key ? "font-semibold text-ember" : ""}`}>
                      <span className="truncate">{c.title}</span><span className="ml-2 text-xs text-pewter">{c.subtitle}</span>
                    </button>
                  )) : null}
                  <button className="flex w-full items-center gap-2 border-t border-[#eef0f3] px-4 py-2.5 text-sm text-danger hover:bg-danger-tint" onClick={() => {
                    api("/auth/logout/", { method: "POST", body: { refresh: session.refresh }, personal: true }).catch(() => undefined);
                    session.clear();
                    router.replace("/login");
                  }}>
                    <Icon name="logout" size={16} />Выйти
                  </button>
                </div>
              ) : null}
            </div>
          </header>
          <main className="min-w-0 flex-1 px-6 py-5">{children}</main>
        </div>
        {toast ? <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#1d2330] px-4 py-3 text-sm font-medium text-white shadow-lg">{toast}</div> : null}
      </div>
    </CabCtx.Provider>
  );
}

"use client";
import { ReactNode, useEffect } from "react";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; loading?: boolean; size?: "sm" | "md" };

export function Button({ variant = "primary", loading, size = "md", className = "", children, disabled, ...rest }: BtnProps) {
  const base = "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed";
  const sz = size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-sm";
  const v = {
    primary: "bg-ember text-paper font-semibold hover:bg-ember-pressed disabled:bg-fog disabled:text-steel",
    secondary: "bg-paper border border-[#d9dde5] text-ink hover:bg-[#f5f6f8] disabled:text-steel",
    ghost: "text-ink hover:bg-fog",
    danger: "bg-paper border border-[#f1c7c2] text-danger hover:bg-danger-tint",
  }[variant];
  return (
    <button className={`${base} ${sz} ${v} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {children}
    </button>
  );
}

export function Input({ label, error, className = "", ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  return (
    <label className="block">
      {label ? <span className="mb-1.5 block text-sm font-medium">{label}</span> : null}
      <input className={`h-9 w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none placeholder:text-steel focus:border-ember ${error ? "border-danger" : ""} ${className}`} {...rest} />
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : null}
    </label>
  );
}

export function Textarea({ label, className = "", ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label ? <span className="mb-1.5 block text-sm font-medium">{label}</span> : null}
      <textarea className={`min-h-24 w-full rounded-lg border border-[#d9dde5] bg-white p-3 text-sm outline-none placeholder:text-steel focus:border-ember ${className}`} {...rest} />
    </label>
  );
}

export function Select({ label, options, className = "", ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; options: [string, string][] }) {
  return (
    <label className="block">
      {label ? <span className="mb-1.5 block text-sm font-medium">{label}</span> : null}
      <select className={`h-9 w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm outline-none focus:border-ember ${className}`} {...rest}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}

const TONES = {
  neutral: "bg-fog text-graphite",
  ember: "bg-ember-tint text-ember",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  dark: "bg-carbon text-paper",
};
export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-tag px-2 text-xs font-semibold ${TONES[tone]}`}>{children}</span>;
}

export const STATUS_TONE: Record<string, Tone> = {
  PENDING: "warning", NEEDS_INFO: "warning", NEW: "warning", IN_PROGRESS: "ember", ON_REVIEW: "warning", APPEAL: "warning",
  PUBLISHED: "success", APPROVED: "success", PAID: "success", CONFIRMED: "danger", DONE: "success", ACTIVE: "success", RESTORED: "success",
  REJECTED: "danger", FAILED: "danger", REVOKED: "danger", BLOCKED: "danger", HIDDEN: "neutral", PAUSED: "neutral",
  ARCHIVED: "neutral", DRAFT: "neutral", DISMISSED: "neutral", EXPIRED: "neutral", REFUNDED: "neutral", CREATED: "neutral",
};
export const STATUS_LABEL: Record<string, string> = {
  PENDING: "На проверке", NEEDS_INFO: "Нужны уточнения", NEW: "Новая", IN_PROGRESS: "В работе", ON_REVIEW: "На проверке",
  APPEAL: "Апелляция", PUBLISHED: "Опубликовано", APPROVED: "Одобрено", PAID: "Оплачен", CONFIRMED: "Подтверждена",
  DONE: "Выполнено", ACTIVE: "Активно", RESTORED: "Восстановлено", REJECTED: "Отклонено", FAILED: "Ошибка", REVOKED: "Отозвано",
  BLOCKED: "Заблокировано", HIDDEN: "Скрыто", PAUSED: "Снято", ARCHIVED: "Архив", DRAFT: "Черновик", DISMISSED: "Отклонена",
  EXPIRED: "Истёк", REFUNDED: "Возврат", CREATED: "Создан",
};

export function Status({ s }: { s: string }) {
  return <Badge tone={STATUS_TONE[s] || "neutral"}>{STATUS_LABEL[s] || s}</Badge>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-[#e3e6ec] bg-paper p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-semibold leading-8">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-[13px] text-graphite">{subtitle}</p> : null}
      </div>
      <div className="flex gap-2">{actions}</div>
    </div>
  );
}

export function Tabs<K extends string>({ value, items, onChange }: { value: K; items: { key: K; label: string; count?: number }[]; onChange: (k: K) => void }) {
  return (
    <div className="mb-4 inline-flex flex-wrap gap-1 rounded-xl border border-[#e3e6ec] bg-white p-1">
      {items.map((it) => (
        <button key={it.key} onClick={() => onChange(it.key)} className={`h-8 rounded-lg px-3.5 text-[13px] font-medium transition-colors ${value === it.key ? "bg-[#1d2330] text-white" : "text-graphite hover:bg-[#f5f6f8] hover:text-ink"}`}>
          {it.label}
          {it.count !== undefined ? <span className={`ml-1.5 ${value === it.key ? "text-white/60" : "text-steel"}`}>{it.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#e3e6ec] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <table className="w-full text-left text-[13.5px]">
        <thead className="border-b border-[#e3e6ec] bg-[#f7f8fa] text-[11px] uppercase tracking-wide text-pewter">
          <tr>{head.map((h, i) => <th key={h + i} className="whitespace-nowrap px-4 py-2.5 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#eef0f3] [&>tr:hover]:bg-[#fafbfc]">{children}</tbody>
      </table>
      {empty ? <div className="p-10 text-center text-sm text-graphite">Здесь пока ничего нет</div> : null}
    </div>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`px-4 py-2.5 align-middle ${className}`}>{children}</td>;
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-abyss/40 p-6" onMouseDown={onClose}>
      <div className={`mt-10 w-full ${wide ? "max-w-4xl" : "max-w-lg"} rounded-2xl bg-paper shadow-2xl`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-fog px-6 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="h-8 w-8 rounded-full text-xl text-steel hover:bg-fog" aria-label="Закрыть">×</button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-6 py-5">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-fog px-6 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Empty({ text = "Пусто" }: { text?: string }) {
  return <div className="rounded-xl border border-dashed border-[#d9dde5] bg-white p-10 text-center text-sm text-graphite">{text}</div>;
}

export function Spinner() {
  return <div className="flex justify-center p-10"><span className="h-6 w-6 animate-spin rounded-full border-2 border-ember border-t-transparent" /></div>;
}

export function ErrorBox({ error }: { error: any }) {
  if (!error) return null;
  return <div className="mb-4 rounded-card bg-danger-tint p-3 text-sm text-danger">{error.message || String(error)}</div>;
}

let toastFn: ((t: string) => void) | null = null;
export function toast(t: string) {
  toastFn?.(t);
}
export function setToastFn(fn: (t: string) => void) {
  toastFn = fn;
}

export function Avatar({ name, size = 36 }: { name?: string | null; size?: number }) {
  const initials = (name || "?").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return (
    <div className="flex shrink-0 items-center justify-center rounded-full bg-ember-tint font-semibold text-ember" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "up" | "down" | "flat" }) {
  return (
    <Card className="!p-4">
      <div className="text-[13px] text-graphite">{label}</div>
      <div className="tabular mt-1 text-[26px] font-semibold leading-8">{value}</div>
      {hint ? <div className={`mt-1 text-xs ${tone === "up" ? "text-success" : tone === "down" ? "text-danger" : "text-pewter"}`}>{hint}</div> : null}
    </Card>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 py-2 text-sm">
      <div className="w-40 shrink-0 text-graphite">{label}</div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

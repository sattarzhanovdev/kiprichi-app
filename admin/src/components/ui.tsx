"use client";
import { ReactNode, useEffect } from "react";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; loading?: boolean; size?: "sm" | "md" };

export function Button({ variant = "primary", loading, size = "md", className = "", children, disabled, ...rest }: BtnProps) {
  const base = "inline-flex items-center justify-center gap-2 rounded-card font-medium transition-colors disabled:cursor-not-allowed";
  const sz = size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm";
  const v = {
    primary: "bg-ember text-paper font-semibold hover:bg-ember-pressed disabled:bg-fog disabled:text-steel",
    secondary: "bg-paper border border-mist text-ink hover:bg-fog disabled:text-steel",
    ghost: "text-ink hover:bg-fog",
    danger: "bg-paper border border-mist text-danger hover:bg-danger-tint",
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
      <input className={`h-10 w-full rounded-card border border-transparent bg-fog px-3 text-sm outline-none placeholder:text-steel focus:border-ink ${error ? "border-danger" : ""} ${className}`} {...rest} />
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : null}
    </label>
  );
}

export function Textarea({ label, className = "", ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label ? <span className="mb-1.5 block text-sm font-medium">{label}</span> : null}
      <textarea className={`min-h-24 w-full rounded-card border border-transparent bg-fog p-3 text-sm outline-none placeholder:text-steel focus:border-ink ${className}`} {...rest} />
    </label>
  );
}

export function Select({ label, options, className = "", ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; options: [string, string][] }) {
  return (
    <label className="block">
      {label ? <span className="mb-1.5 block text-sm font-medium">{label}</span> : null}
      <select className={`h-10 w-full rounded-card border border-transparent bg-fog px-3 text-sm outline-none focus:border-ink ${className}`} {...rest}>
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
  return <div className={`rounded-card border border-mist bg-paper p-5 ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-semibold leading-9">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-graphite">{subtitle}</p> : null}
      </div>
      <div className="flex gap-2">{actions}</div>
    </div>
  );
}

export function Tabs<K extends string>({ value, items, onChange }: { value: K; items: { key: K; label: string; count?: number }[]; onChange: (k: K) => void }) {
  return (
    <div className="mb-5 flex gap-6 border-b border-fog">
      {items.map((it) => (
        <button key={it.key} onClick={() => onChange(it.key)} className={`-mb-px border-b-2 pb-3 text-sm font-medium ${value === it.key ? "border-ember text-ink" : "border-transparent text-pewter hover:text-ink"}`}>
          {it.label}
          {it.count !== undefined ? <span className="ml-1.5 text-steel">{it.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-card border border-mist">
      <table className="w-full text-left text-sm">
        <thead className="bg-fog text-xs uppercase tracking-wide text-pewter">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-fog">{children}</tbody>
      </table>
      {empty ? <div className="p-10 text-center text-sm text-graphite">Пусто</div> : null}
    </div>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-top ${className}`}>{children}</td>;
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
  return <div className="rounded-card border border-dashed border-mist p-10 text-center text-sm text-graphite">{text}</div>;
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

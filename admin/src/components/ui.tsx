"use client";
import { ReactNode, useEffect } from "react";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; loading?: boolean; size?: "sm" | "md" };

export function Button({ variant = "primary", loading, size = "md", className = "", children, disabled, ...rest }: BtnProps) {
  const base =
    "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[var(--ease-apple)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45";
  const sz = size === "sm" ? "h-8 rounded-[9px] px-3 text-[13px]" : "h-9 rounded-[10px] px-4 text-sm";
  const v = {
    primary: "bg-ember text-paper shadow-[0_1px_2px_rgba(184,97,26,0.25)] hover:bg-ember-pressed",
    secondary: "border border-line-soft bg-paper text-ink shadow-card hover:border-line hover:bg-fog/60",
    ghost: "text-graphite hover:bg-fog hover:text-ink",
    danger: "border border-danger/20 bg-paper text-danger hover:border-danger/35 hover:bg-danger-tint",
  }[variant];
  return (
    <button className={`${base} ${sz} ${v} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {children}
    </button>
  );
}

const LABEL = "mb-1.5 block text-[13px] font-medium text-graphite";

export function Input({ label, error, className = "", ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  return (
    <label className="block">
      {label ? <span className={LABEL}>{label}</span> : null}
      <input className={`field w-full px-3 ${error ? "!border-danger" : ""} ${className}`} {...rest} />
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : null}
    </label>
  );
}

export function Textarea({ label, className = "", ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label ? <span className={LABEL}>{label}</span> : null}
      <textarea className={`field !h-auto min-h-24 w-full px-3 py-2 leading-5 ${className}`} {...rest} />
    </label>
  );
}

export function Select({ label, options, className = "", ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; options: [string, string][] }) {
  return (
    <label className="block">
      {label ? <span className={LABEL}>{label}</span> : null}
      <select className={`field w-full cursor-pointer pl-3 ${className}`} {...rest}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}

const TONES = {
  neutral: "bg-fog text-graphite",
  ember: "bg-ember-tint text-ember-ink",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  info: "bg-info-tint text-info",
  dark: "bg-carbon/90 text-paper",
};
export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex h-[22px] items-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium ${TONES[tone]}`}>{children}</span>;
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
  BLOCKED: "Заблокировано", DELETED: "Удалено", HIDDEN: "Скрыто", PAUSED: "Снято", ARCHIVED: "Архив", DRAFT: "Черновик", DISMISSED: "Отклонена",
  EXPIRED: "Истёк", REFUNDED: "Возврат", CREATED: "Создан",
};

const DOT: Record<Tone, string> = {
  neutral: "bg-steel", ember: "bg-ember", success: "bg-success", warning: "bg-warning", danger: "bg-danger", info: "bg-info", dark: "bg-paper",
};

/** У заказов свои слова: PENDING — это ожидание оплаты, а не проверка. */
export const ORDER_STATUS: Record<string, string> = {
  CREATED: "Создан", PENDING: "Ждёт оплаты", PAID: "Оплачен", FAILED: "Не прошёл", EXPIRED: "Не оплачен", REFUNDED: "Возврат",
};

export function Status({ s, label }: { s: string; label?: string }) {
  const tone = STATUS_TONE[s] || "neutral";
  return (
    <Badge tone={tone}>
      <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />
      {label || STATUS_LABEL[s] || s}
    </Badge>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card border border-line-soft bg-paper p-5 shadow-card ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.022em] text-ink">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-pewter">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Сегментированный переключатель в духе iOS. */
export function Tabs<K extends string>({ value, items, onChange }: { value: K; items: { key: K; label: string; count?: number }[]; onChange: (k: K) => void }) {
  return (
    <div className="mb-5 inline-flex max-w-full flex-wrap gap-0.5 rounded-xl bg-[#ebe6df] p-[3px]">
      {items.map((it) => {
        const on = value === it.key;
        return (
          <button key={it.key} onClick={() => onChange(it.key)}
            className={`h-8 rounded-[9px] px-3.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200 ease-[var(--ease-apple)] ${on ? "bg-paper text-ink shadow-[0_1px_3px_rgba(21,25,30,0.1),0_1px_1px_rgba(21,25,30,0.04)]" : "text-graphite hover:text-ink"}`}>
            {it.label}
            {it.count !== undefined ? <span className={`ml-1.5 tabular ${on ? "text-pewter" : "text-steel"}`}>{it.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line-soft bg-paper shadow-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line-soft text-[12px] text-pewter">
          <tr>{head.map((h, i) => <th key={h + i} className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-hairline [&>tr]:transition-colors [&>tr:hover]:bg-[#faf8f5]">{children}</tbody>
      </table>
      {empty ? <div className="px-6 py-12 text-center text-sm text-steel">Здесь пока ничего нет</div> : null}
    </div>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-middle ${className}`}>{children}</td>;
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex animate-fade items-start justify-center overflow-y-auto bg-carbon/25 p-6 backdrop-blur-[6px]" onMouseDown={onClose}>
      <div className={`mt-[8vh] w-full animate-rise ${wide ? "max-w-4xl" : "max-w-lg"} overflow-hidden rounded-[20px] bg-paper shadow-pop`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-full bg-fog text-graphite transition-colors hover:bg-[#e8e3dc] hover:text-ink" aria-label="Закрыть">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-6 pb-5 pt-2">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-hairline bg-[#faf8f5] px-6 py-3.5">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Empty({ text = "Пусто" }: { text?: string }) {
  return <div className="rounded-card border border-dashed border-line bg-paper/60 px-6 py-12 text-center text-sm text-steel">{text}</div>;
}

export function Spinner() {
  return <div className="flex justify-center p-12"><span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-ember" /></div>;
}

export function ErrorBox({ error }: { error: any }) {
  if (!error) return null;
  return <div className="mb-4 rounded-xl border border-danger/15 bg-danger-tint px-4 py-3 text-sm text-danger">{error.message || String(error)}</div>;
}

let toastFn: ((t: string) => void) | null = null;
export function toast(t: string) {
  toastFn?.(t);
}
export function setToastFn(fn: (t: string) => void) {
  toastFn = fn;
}

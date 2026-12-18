"use client";
import { useEffect, useState } from "react";

import { apiFile } from "@/lib/api";

import { Icon } from "./Icons";
import { Modal, toast } from "./ui";

const KIND: Record<string, string> = { passport: "Паспорт", license: "Лицензия", certificate: "Свидетельство", other: "Другой документ" };

/** Телефон присылает имя файла в виде %D0%A1… */
const readable = (name: string) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

/** Документ заявителя: фото видно сразу, PDF открывается по нажатию. Каждая загрузка пишется в аудит. */
export function RoleDoc({ role, d }: { role: string; d: { id: string; kind: string; name: string } }) {
  const name = readable(d.name);
  const isImage = /\.(jpe?g|png|webp)$/i.test(name);
  const path = `/role-applications/${role}/documents/${d.id}/`;
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isImage) return;
    let alive = true;
    apiFile(path).then((b) => alive && setUrl(URL.createObjectURL(b))).catch((e) => alive && setFailed(e.message));
    return () => {
      alive = false;
    };
  }, [path, isImage]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const show = async () => {
    if (url) return setOpen(true);
    setBusy(true);
    try {
      const b = await apiFile(path);
      const link = URL.createObjectURL(b);
      setFailed(null);
      if (b.type === "application/pdf" || b.type.startsWith("image/")) {
        setUrl(link);
        setOpen(true);
      } else {
        Object.assign(document.createElement("a"), { href: link, download: name }).click();
        setTimeout(() => URL.revokeObjectURL(link), 10_000);
      }
    } catch (e: any) {
      setFailed(e.message);
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button onClick={show} disabled={busy} className="rounded-xl border border-line-soft bg-paper p-2 text-left transition-colors hover:bg-fog">
        {isImage && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="aspect-[4/3] w-full rounded-lg bg-fog object-cover" />
        ) : (
          <div className={`flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg bg-fog px-2 text-center text-sm ${failed ? "text-danger" : "text-graphite"}`}>
            <Icon name="book" size={22} />{failed || (busy || isImage ? "Загружаем…" : "Открыть документ")}
          </div>
        )}
        <div className="mt-1.5 text-[13px] font-medium">{KIND[d.kind] || d.kind}</div>
        <div className="truncate text-xs text-pewter">{name}</div>
      </button>
      <Modal open={open && !!url} onClose={() => setOpen(false)} title={KIND[d.kind] || name} wide>
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url || ""} alt={name} className="mx-auto max-h-[64vh] rounded-xl object-contain" />
        ) : <iframe src={url || ""} title={name} className="h-[64vh] w-full rounded-xl border border-line-soft" />}
      </Modal>
    </>
  );
}

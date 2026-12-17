"use client";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui";
import { ApiError, api, session } from "@/lib/api";
import { Cabinet, chooseCabinet, loadCabinets } from "@/lib/cabinets";

/** W-01: вход по номеру телефона и коду из SMS, W-02: выбор рабочего пространства. */
export default function Login() {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code" | "pick" | "none">("phone");
  const [digits, setDigits] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [cabinets, setCabinets] = useState<Cabinet[]>([]);
  const codeRef = useRef<HTMLInputElement>(null);
  const phone = `+996${digits}`;

  useEffect(() => {
    if (!resendIn) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (session.access) afterLogin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function afterLogin() {
    try {
      const list = await loadCabinets();
      if (list.length === 1) {
        await chooseCabinet(list[0]);
        router.replace("/");
      } else if (list.length) {
        setCabinets(list);
        setStep("pick");
      } else setStep("none");
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 401) setStep("phone");
      else setError(e.message);
    }
  }

  async function requestCode(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    if (digits.length !== 9) return setError("Введите 9 цифр номера");
    setBusy(true);
    try {
      const r = await api<any>("/auth/otp/request/", { method: "POST", body: { phone, consent: true }, personal: true });
      setResendIn(r.resend_in || 60);
      setStep("code");
      setTimeout(() => codeRef.current?.focus(), 50);
    } catch (e: any) {
      if (e.code === "otp_too_often") {
        setResendIn(e.details?.retry_after || 60);
        setStep("code");
      } else setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<any>("/auth/otp/verify/", { method: "POST", body: { phone, code }, personal: true });
      session.setTokens(r.access, r.refresh);
      await afterLogin();
    } catch (e: any) {
      setError(e.details?.attempts_left !== undefined ? `${e.message}. Осталось попыток: ${e.details.attempts_left}` : e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f0f2f5] p-6">
      <div className="w-full max-w-[400px] rounded-2xl bg-white p-8 shadow-[0_8px_30px_rgba(16,24,40,0.08)]">
        <div className="mb-6 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/brick.png`} alt="Кирпичи" width={40} height={40} className="h-10 w-10 object-contain" />
          <div className="leading-tight"><div className="text-[16px] font-semibold">Кирпичи</div><div className="text-[11px] uppercase tracking-wider text-pewter">Кабинет риелтора</div></div>
        </div>

        {step === "phone" ? (
          <form onSubmit={requestCode}>
            <h1 className="text-[22px] font-semibold">Вход в кабинет</h1>
            <p className="mt-1 text-sm text-graphite">Тот же номер, что и в приложении. Пришлём код в SMS.</p>
            <label className="mt-6 block text-sm font-medium">Номер телефона</label>
            <div className="mt-1.5 flex h-11 items-center rounded-lg border border-[#d9dde5] px-3 focus-within:border-ember">
              <span className="mr-2 text-sm text-graphite">+996</span>
              <input autoFocus inputMode="numeric" value={digits} onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 9))}
                placeholder="700 123 456" className="h-full flex-1 bg-transparent text-[15px] outline-none" />
            </div>
            {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
            <Button className="mt-5 !h-11 w-full" loading={busy}>Получить код</Button>
          </form>
        ) : null}

        {step === "code" ? (
          <form onSubmit={verify}>
            <h1 className="text-[22px] font-semibold">Код из SMS</h1>
            <p className="mt-1 text-sm text-graphite">Отправили на {phone}. <button type="button" className="text-ember" onClick={() => { setStep("phone"); setCode(""); }}>Изменить</button></p>
            <input ref={codeRef} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="tabular mt-6 h-12 w-full rounded-lg border border-[#d9dde5] px-3 text-center text-[22px] tracking-[0.4em] outline-none focus:border-ember" placeholder="••••" />
            {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
            <Button className="mt-5 !h-11 w-full" loading={busy} disabled={code.length < 4}>Войти</Button>
            <button type="button" disabled={resendIn > 0 || busy} onClick={() => requestCode()} className="mt-3 w-full text-sm text-ember disabled:text-steel">
              {resendIn > 0 ? `Отправить снова через ${resendIn} с` : "Отправить код снова"}
            </button>
          </form>
        ) : null}

        {step === "pick" ? (
          <div>
            <h1 className="text-[22px] font-semibold">Выберите кабинет</h1>
            <p className="mt-1 text-sm text-graphite">Сменить кабинет можно в любой момент в меню.</p>
            <div className="mt-5 space-y-2">
              {cabinets.map((c) => (
                <button key={c.key} onClick={async () => { await chooseCabinet(c); router.replace("/"); }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#e3e6ec] px-4 py-3 text-left hover:border-ember hover:bg-ember-tint">
                  <div><div className="text-sm font-semibold">{c.title}</div><div className="text-xs text-pewter">{c.subtitle}</div></div>
                  <span className="text-ember">→</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {step === "none" ? (
          <div>
            <h1 className="text-[22px] font-semibold">Нет профессионального кабинета</h1>
            <p className="mt-2 text-sm text-graphite">Кабинет доступен риелторам, агентствам и компаниям. Подключите роль в приложении «Кирпичи»: Профиль → Стать риелтором. После одобрения войдите снова.</p>
            {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
            <Button variant="secondary" className="mt-5 w-full" onClick={() => { session.clear(); setStep("phone"); }}>Войти с другим номером</Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

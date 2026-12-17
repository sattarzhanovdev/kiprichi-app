"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, ErrorBox, Input } from "@/components/ui";
import { api, tokens } from "@/lib/api";

/** A-00: вход в админ-панель — пароль + одноразовый код (2FA). */
export default function Login() {
  const router = useRouter();
  const [step, setStep] = useState<"password" | "code">("password");
  const [phone, setPhone] = useState("");
  const [testOtp, setTestOtp] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (step === "password") {
        const r = await api("/auth/login/", { method: "POST", body: { phone, password } });
        setPhone(r.phone);
        setPassword("");
        setTestOtp(r.test_otp);
        setStep("code");
      } else {
        const r = await api("/auth/verify/", { method: "POST", body: { phone, code } });
        tokens.set(r.access, r.refresh);
        localStorage.setItem("adm_staff", JSON.stringify(r.staff));
        router.replace("/");
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-[400px] animate-rise">
        <div className="mb-8 flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${process.env.NEXT_PUBLIC_ADMIN_PATH || ""}/brick.png`} alt="Кирпичи" width={64} height={64} className="h-16 w-16 object-contain" />
          <h1 className="mt-5 text-[26px] font-semibold tracking-[-0.022em]">Кирпичи</h1>
          <p className="mt-1 text-sm text-pewter">Панель управления платформой</p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-[20px] border border-line-soft bg-paper p-7 shadow-lift">
          <div>
            <h2 className="text-[19px] font-semibold">{step === "password" ? "Вход для сотрудников" : "Код подтверждения"}</h2>
            <p className="mt-1 text-sm text-pewter">{step === "password" ? "Телефон и пароль сотрудника платформы" : testOtp ? "Введите тестовый код администратора" : `Мы отправили код на ${phone}.`}</p>
          </div>
          <ErrorBox error={error} />
          {step === "password" ? (
            <>
              <Input label="Телефон" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="username" />
              <Input label="Пароль" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
            </>
          ) : (
            <Input label="Код" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
          )}
          <Button type="submit" className="w-full" loading={loading} disabled={step === "password" ? !password : code.length < 4}>
            {step === "password" ? "Продолжить" : "Войти"}
          </Button>
          {step === "code" ? <Button type="button" variant="ghost" className="w-full" onClick={() => setStep("password")}>Назад</Button> : null}
        </form>
        <p className="mt-6 text-center text-xs text-steel">Все действия записываются в журнал аудита</p>
      </div>
    </div>
  );
}

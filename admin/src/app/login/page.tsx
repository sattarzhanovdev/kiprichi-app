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
    <div className="flex min-h-screen">
      <div className="hidden w-[44%] flex-col justify-between bg-abyss p-12 text-paper lg:flex">
        <div className="text-xl font-semibold">Кирпичи</div>
        <div>
          <h1 className="text-5xl font-semibold leading-[1.1] tracking-tight">Админ-панель платформы</h1>
          <p className="mt-4 max-w-md text-mist">Модерация, проверка ролей, жалобы, тарифы, бонусы и финансы — в одном месте.</p>
        </div>
        <div className="text-xs text-steel">Все действия записываются в журнал аудита</div>
      </div>
      <div className="flex flex-1 items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <h2 className="text-2xl font-semibold">{step === "password" ? "Вход для сотрудников" : "Код подтверждения"}</h2>
          <p className="text-sm text-graphite">{step === "password" ? "Телефон и пароль сотрудника платформы" : testOtp ? "Введите тестовый код администратора" : `Мы отправили код на ${phone}.`}</p>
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
      </div>
    </div>
  );
}

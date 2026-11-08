// Второй шаг входа админа платформы (10 §4.2: «админам — плюс TOTP»). Экран
// включается, когда /v1/me отвечает secondStep = required. Код проверяет
// сервер; после успеха профиль перечитывается и открывается админка.
// В демо (только выдуманные данные) сервер отдаёт текущий код — он показан
// под полем с пометкой «демо», как код SMS на экране входа. В рабочем режиме
// адреса демо-кода нет и строки нет.
import { ADMIN_STEP } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { confirmTotp, demoTotpCode, meQueryOptions, signOut } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { LogOut } from "@/components/ui/icons";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { AuthLayout, StepHeader } from "./auth-layout";
import { FormAlert, failureText } from "./form-alert";

const TOTP_LENGTH = ADMIN_STEP.digits;

export function TotpScreen() {
  const [code, setCode] = useState("");
  const queryClient = useQueryClient();
  const verify = useMutation({
    mutationFn: (value: string) => confirmTotp(value),
    onError: () => setCode(""),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meQueryOptions().queryKey }),
  });
  // Код меняется раз в 30 секунд — перечитываем, пока экран открыт.
  const demo = useQuery({
    queryKey: ["second-step", "demo-code"],
    queryFn: demoTotpCode,
    refetchInterval: 5_000,
    retry: false,
  });
  // 429: сколько ждать — из ответа сервера (без обратного отсчёта: окно 15 минут).
  const wait = verify.error instanceof ApiFailure ? (verify.error.retryAfterSec ?? 60) : 0;
  const message = failureText(verify.error, wait);
  const submit = (value: string) => {
    if (value.length === TOTP_LENGTH && !verify.isPending) verify.mutate(value);
  };

  return (
    <AuthLayout>
      <form
        className="flex flex-col gap-xl"
        onSubmit={(event) => {
          event.preventDefault();
          submit(code);
        }}
        noValidate
      >
        <StepHeader title={t.auth.totp.title}>{t.auth.totp.lead(TOTP_LENGTH)}</StepHeader>
        <div className="flex flex-col gap-sm">
          <InputOTP
            maxLength={TOTP_LENGTH}
            value={code}
            onChange={setCode}
            onComplete={submit}
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="^\d+$"
            pushPasswordManagerStrategy="none"
            aria-label={t.auth.totp.label}
            aria-invalid={
              (verify.error instanceof ApiFailure && verify.error.kind === "rejected") || undefined
            }
          >
            <InputOTPGroup>
              {Array.from({ length: TOTP_LENGTH }, (_, index) => (
                <InputOTPSlot key={index} index={index} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          {message ? <FormAlert>{message}</FormAlert> : null}
          {demo.data ? (
            <p className="self-start rounded-md bg-badge px-md py-xs text-small text-badge-ink">
              {t.auth.totp.demo} <span className="tabular text-small-strong">{demo.data.code}</span>
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-md">
          <Button
            type="submit"
            className="w-full"
            disabled={code.length < TOTP_LENGTH || verify.isPending}
          >
            {verify.isPending ? <Spinner /> : null}
            {t.common.confirm}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => void signOut()}>
            <LogOut aria-hidden="true" />
            {t.common.logout}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}

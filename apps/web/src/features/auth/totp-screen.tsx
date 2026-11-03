// Второй фактор админов платформы (10 §4.2: «админам — плюс TOTP»). Экран
// включается флагом totpRequired из /v1/me. Серверной проверки в фазе 0 нет —
// адаптер честно отвечает «пока не подключена», а выйти можно всегда.
import { useMutation } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { confirmTotp, signOut } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { AuthLayout, StepHeader } from "./auth-layout";
import { FormAlert, failureText } from "./form-alert";

const TOTP_LENGTH = 6;

export function TotpScreen() {
  const [code, setCode] = useState("");
  const verify = useMutation({
    mutationFn: (value: string) => confirmTotp(value),
    onError: () => setCode(""),
  });
  const message = failureText(verify.error, 0);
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
        <StepHeader title="Подтвердите вход">
          Вход в админку платформы защищён вторым шагом. Введите 6 цифр из
          приложения-аутентификатора.
        </StepHeader>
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
            aria-label="Код из приложения"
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
        </div>
        <div className="flex flex-col gap-md">
          <Button
            type="submit"
            className="w-full"
            disabled={code.length < TOTP_LENGTH || verify.isPending}
          >
            {verify.isPending ? <Spinner /> : null}
            Подтвердить
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => void signOut()}>
            <LogOut aria-hidden="true" />
            Выйти
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}

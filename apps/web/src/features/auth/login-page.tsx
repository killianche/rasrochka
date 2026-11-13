// Вход по коду (10 §4.2): телефон → код (или обратный звонок) → кабинет.
// Второй фактор админов — экран TotpScreen за входом, по флагу из /v1/me.
// Состояния: отправка, неверный код, лимит (429 + Retry-After — отсчёт),
// нет сети, сервер недоступен — всё через ApiFailure адаптера.
import { OTP, webDevHref, webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { confirmLogin, type LoginChallenge, startLogin } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { takeReturnTo } from "@/api/return-to";
import { Spinner } from "@/components/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowLeft } from "@/components/ui/icons";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { formatWait, useSecondsLeft } from "@/lib/countdown";
import { formatPhone, isMobileNational, toE164 } from "@/lib/phone";
import { AuthLayout, StepHeader } from "./auth-layout";
import { DEMO_WHO_KEY } from "./demo-who";
import { FormAlert, failureText } from "./form-alert";
import { PhoneField } from "./phone-field";

const CODE_LENGTH = OTP.digits;

/** Отказ по существу (неверный номер или код) — красим поле; сеть и 429 — нет. */
function isRejection(error: unknown): boolean {
  return error instanceof ApiFailure && error.kind === "rejected";
}

type Step = { name: "phone" } | { name: "confirm"; challenge: LoginChallenge; sentAt: number };

/** Лимит 429 общий для номера: и для «Получить код», и для «Отправить ещё раз». */
function useRateLimit() {
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const secondsLeft = useSecondsLeft(retryAt);
  const noteFailure = (error: unknown) => {
    if (error instanceof ApiFailure && error.kind === "rate_limited") {
      setRetryAt(Date.now() + (error.retryAfterSec ?? 60) * 1000);
    }
  };
  return { secondsLeft, noteFailure };
}

export function LoginPage() {
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<Step>({ name: "phone" });
  const rateLimit = useRateLimit();

  return (
    <AuthLayout>
      {/* Только сборка демо: после ночного сброса — обратно в ту же роль (М-7). */}
      {import.meta.env.VITE_DEMO_LOGIN === "1" ? <DemoAgain /> : null}
      {step.name === "phone" ? (
        <PhoneStep
          phone={phone}
          onPhoneChange={setPhone}
          rateLimit={rateLimit}
          onSent={(challenge) => setStep({ name: "confirm", challenge, sentAt: Date.now() })}
        />
      ) : step.challenge.method === "code" ? (
        <CodeStep
          key={step.challenge.otpId}
          phone={phone}
          challenge={step.challenge}
          sentAt={step.sentAt}
          rateLimit={rateLimit}
          onBack={() => setStep({ name: "phone" })}
          onResent={(challenge) => setStep({ name: "confirm", challenge, sentAt: Date.now() })}
        />
      ) : (
        <CallStep
          phone={phone}
          challenge={step.challenge}
          onBack={() => setStep({ name: "phone" })}
        />
      )}
    </AuthLayout>
  );
}

/** Демо: последняя ссылка входа (её запоминает страница /demo/<кто>). */
function DemoAgain() {
  const who = localStorage.getItem(DEMO_WHO_KEY);
  if (who === null || !/^[a-z-]{2,40}$/.test(who)) return null;
  return (
    // Длинная подпись — в две строки на 390 px, а не за край экрана (снимок цикла 8).
    <a
      href={webDevHref("demo-login", { who })}
      className={`${buttonVariants({ variant: "soft" })} h-auto min-h-touch max-w-full whitespace-normal py-sm text-center`}
    >
      {t.auth.demoLink.again}
    </a>
  );
}

type RateLimit = ReturnType<typeof useRateLimit>;

function PhoneStep({
  phone,
  onPhoneChange,
  rateLimit,
  onSent,
}: {
  phone: string;
  onPhoneChange: (national: string) => void;
  rateLimit: RateLimit;
  onSent: (challenge: LoginChallenge) => void;
}) {
  const [hint, setHint] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (national: string) => startLogin(toE164(national)),
    onSuccess: onSent,
    onError: rateLimit.noteFailure,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (phone.length < 10) {
      setHint(t.auth.phone.incomplete);
      return;
    }
    if (!isMobileNational(phone)) {
      setHint(t.auth.phone.notMobile);
      return;
    }
    setHint(null);
    send.mutate(phone);
  };

  const waiting = rateLimit.secondsLeft > 0;
  const message = hint ?? failureText(send.error, rateLimit.secondsLeft);
  const invalid = hint !== null || isRejection(send.error);

  return (
    <form className="flex flex-col gap-xl" onSubmit={submit} noValidate>
      <StepHeader title={t.auth.login.title} art="store">
        {t.auth.login.lead}
      </StepHeader>
      <div className="flex flex-col gap-sm">
        <Label htmlFor="phone">{t.common.fields.phone}</Label>
        <PhoneField
          id="phone"
          name="phone"
          autoFocus
          value={phone}
          onValueChange={(next) => {
            onPhoneChange(next);
            setHint(null);
          }}
          aria-invalid={invalid || undefined}
          aria-describedby={message ? "phone-message" : undefined}
        />
        <div id="phone-message">{message ? <FormAlert>{message}</FormAlert> : null}</div>
      </div>
      <Button type="submit" disabled={send.isPending || waiting} className="w-full">
        {send.isPending ? <Spinner /> : null}
        {send.isPending ? t.auth.login.sending : t.auth.login.getCode}
      </Button>
    </form>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" className="-ml-md self-start" onClick={onClick}>
      <ArrowLeft aria-hidden="true" />
      {t.auth.login.changePhone}
    </Button>
  );
}

/** После входа — туда, откуда выкинуло истечение сессии (В-11), иначе на главную. */
function useSignedIn() {
  const navigate = useNavigate();
  return () => {
    const back = takeReturnTo();
    return back ? navigate({ href: back }) : navigate({ to: webPath("home") });
  };
}

function CodeStep({
  phone,
  challenge,
  sentAt,
  rateLimit,
  onBack,
  onResent,
}: {
  phone: string;
  challenge: Extract<LoginChallenge, { method: "code" }>;
  sentAt: number;
  rateLimit: RateLimit;
  onBack: () => void;
  onResent: (challenge: LoginChallenge) => void;
}) {
  const [code, setCode] = useState("");
  const signedIn = useSignedIn();
  const confirm = useMutation({
    mutationFn: (value: string) => confirmLogin(challenge.otpId, value),
    onSuccess: (result) => {
      if (result.status === "signed_in") void signedIn();
    },
    onError: (error) => {
      rateLimit.noteFailure(error);
      setCode("");
    },
  });
  const resend = useMutation({
    mutationFn: () => startLogin(toE164(phone)),
    onSuccess: onResent,
    onError: rateLimit.noteFailure,
  });

  const resendLeft = useSecondsLeft(sentAt + challenge.resendInSec * 1000);
  const waitLeft = Math.max(resendLeft, rateLimit.secondsLeft);
  const error = confirm.error ?? resend.error;
  const message = failureText(error, rateLimit.secondsLeft);
  const invalid = isRejection(confirm.error);

  const submit = (value: string) => {
    if (value.length === CODE_LENGTH && !confirm.isPending) confirm.mutate(value);
  };

  return (
    <form
      className="flex flex-col gap-xl"
      onSubmit={(event) => {
        event.preventDefault();
        submit(code);
      }}
      noValidate
    >
      <BackButton onClick={onBack} />
      <StepHeader title={t.auth.code.title}>
        {t.auth.code.sentTo}{" "}
        <span className="tabular whitespace-nowrap text-ink">{formatPhone(phone)}</span>
      </StepHeader>
      <div className="flex flex-col gap-sm">
        <InputOTP
          maxLength={CODE_LENGTH}
          value={code}
          onChange={setCode}
          onComplete={submit}
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="^\d+$"
          pushPasswordManagerStrategy="none"
          aria-label={t.auth.code.label}
          aria-invalid={invalid || undefined}
        >
          <InputOTPGroup>
            {Array.from({ length: CODE_LENGTH }, (_, index) => (
              <InputOTPSlot key={index} index={index} aria-invalid={invalid || undefined} />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {message ? <FormAlert>{message}</FormAlert> : null}
        {challenge.devCode ? (
          <p className="self-start rounded-md bg-badge px-md py-xs text-small text-badge-ink">
            {t.auth.code.devCode}{" "}
            <span className="tabular text-small-strong">{challenge.devCode}</span>
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-md">
        <Button
          type="submit"
          disabled={code.length < CODE_LENGTH || confirm.isPending}
          className="w-full"
        >
          {confirm.isPending ? <Spinner /> : null}
          {confirm.isPending ? t.common.checking : t.auth.code.submit}
        </Button>
        {waitLeft > 0 ? (
          <p className="text-center text-small text-mute">
            {t.auth.code.resendIn} <span className="tabular">{formatWait(waitLeft)}</span>
          </p>
        ) : (
          <Button
            variant="ghost"
            className="w-full"
            disabled={resend.isPending}
            onClick={() => resend.mutate()}
          >
            {resend.isPending ? <Spinner /> : null}
            {t.auth.code.resend}
          </Button>
        )}
      </div>
    </form>
  );
}

function CallStep({
  phone,
  challenge,
  onBack,
}: {
  phone: string;
  challenge: Extract<LoginChallenge, { method: "call" }>;
  onBack: () => void;
}) {
  const signedIn = useSignedIn();
  const [waitingNote, setWaitingNote] = useState(false);
  const check = useMutation({
    mutationFn: () => confirmLogin(challenge.otpId),
    onSuccess: (result) => {
      if (result.status === "signed_in") void signedIn();
      else setWaitingNote(true);
    },
  });
  const message = failureText(check.error, 0);

  return (
    <div className="flex flex-col gap-xl">
      <BackButton onClick={onBack} />
      <StepHeader title={t.auth.call.title}>
        {t.auth.call.lead}{" "}
        <span className="tabular whitespace-nowrap text-ink">{formatPhone(phone)}</span>.
      </StepHeader>
      <a
        href={`tel:+${challenge.callPhone.replace(/\D/g, "")}`}
        className="tabular card px-lg py-xl text-center text-title text-ink"
      >
        {challenge.callPhonePretty}
      </a>
      {message ? <FormAlert>{message}</FormAlert> : null}
      {waitingNote && !message ? <FormAlert tone="info">{t.auth.call.notYet}</FormAlert> : null}
      <Button className="w-full" disabled={check.isPending} onClick={() => check.mutate()}>
        {check.isPending ? <Spinner /> : null}
        {t.auth.call.done}
      </Button>
    </div>
  );
}

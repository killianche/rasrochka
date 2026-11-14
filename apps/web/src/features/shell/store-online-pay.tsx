// Онлайн-оплата (фаза 4, п. 1, D-135): владелец подключает свой магазин ЮKassa
// — покупатели платят взнос в приложении картой или по СБП, деньги сразу на
// счёт магазина, платёж сам ложится в график и кассу. Пункт меню у имени —
// только владельцу (org.onlinePay). Ключ уходит на сервер один раз и назад не
// показывается. Ниже — последние оплаты и «Требуют внимания» (деньги пришли,
// а в график не легли — вернуть в ЮKassa).
import { formatRub } from "@rasrochka/core";
import { formatDateTime, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import {
  connectOrgOnlinePay,
  disconnectOrgOnlinePay,
  type OrgOnlinePay,
  orgOnlinePayQueryOptions,
} from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Fact, List, ListRow } from "@/components/ui/list-row";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert, failureText } from "@/features/auth/form-alert";

const S = t.onlinePay.settings;

export function StoreOnlinePaySheet({ onClose }: { onClose: () => void }) {
  const pay = useQuery(orgOnlinePayQueryOptions());
  return (
    <BottomSheet title={S.title} onClose={onClose}>
      {pay.data ? (
        <StoreOnlinePay value={pay.data} />
      ) : pay.isError ? (
        <FormAlert>{failureText(pay.error, 0)}</FormAlert>
      ) : (
        <Skeleton className="h-button w-full" />
      )}
    </BottomSheet>
  );
}

function statusText(v: OrgOnlinePay): string {
  if (!v.enabled) return S.off;
  if (v.provider === "fake") return S.onFake;
  return v.testMode ? S.onTest : S.on;
}

export function StoreOnlinePay({ value }: { value: OrgOnlinePay }) {
  const queryClient = useQueryClient();
  const set = (data: OrgOnlinePay) =>
    queryClient.setQueryData(orgOnlinePayQueryOptions().queryKey, data);
  const disable = useMutation({ mutationFn: disconnectOrgOnlinePay, onSuccess: set });
  const problems = value.attempts.filter((a) => a.problem !== null);
  const recent = value.attempts.filter((a) => a.problem === null).slice(0, 10);
  return (
    <div className="flex flex-col gap-lg">
      <p className="text-small text-mute">{S.intro}</p>
      <p className="text-body-strong" aria-live="polite" data-testid="online-pay-status">
        {statusText(value)}
        {value.enabled && value.shopId ? (
          <span className="text-mute tabular"> · {value.shopId}</span>
        ) : null}
      </p>
      {value.enabled ? (
        <>
          <p className="text-small text-mute">{S.fee}</p>
          {value.receipts ? <p className="text-small text-mute">{S.receipts}</p> : null}
          {value.provider === "yookassa" ? (
            <div className="flex flex-col gap-xs">
              <p className="text-small-strong">{S.webhookTitle}</p>
              <code className="break-all rounded-md bg-surface-2 px-sm py-xs text-small">
                {value.webhookUrl}
              </code>
              <p className="text-small text-mute">{S.webhookHint}</p>
            </div>
          ) : null}
          <Button
            variant="soft"
            disabled={disable.isPending}
            onClick={() => {
              if (window.confirm(S.disconnectConfirm)) disable.mutate();
            }}
          >
            {disable.isPending ? <Spinner /> : null}
            {S.disconnect}
          </Button>
          {disable.isError ? <FormAlert>{S.saveError}</FormAlert> : null}
        </>
      ) : (
        <ConnectForm fakeAvailable={value.fakeAvailable} onDone={set} />
      )}

      {problems.length > 0 ? (
        <section className="flex flex-col gap-sm" aria-labelledby="online-pay-problems">
          <h3 id="online-pay-problems" className="text-body-strong text-danger-ink">
            {S.problems}
          </h3>
          <p className="text-small text-mute">{S.problemsHint}</p>
          <Attempts items={problems} />
        </section>
      ) : null}
      <section className="flex flex-col gap-sm" aria-labelledby="online-pay-recent">
        <h3 id="online-pay-recent" className="text-body-strong">
          {S.attempts}
        </h3>
        {recent.length === 0 ? (
          <p className="text-small text-mute">{S.attemptsEmpty}</p>
        ) : (
          <Attempts items={recent} />
        )}
      </section>
    </div>
  );
}

function Attempts({ items }: { items: OrgOnlinePay["attempts"] }) {
  return (
    <List>
      {items.map((a, i) => (
        <ListRow
          key={a.id}
          step={i}
          title={`№ ${a.number}`}
          fact={
            <Fact>
              {[
                formatDateTime(a.createdAt),
                a.problem ? S.problem[a.problem] : (S.status[a.status] ?? a.status),
              ].join(" · ")}
            </Fact>
          }
          amount={formatRub(BigInt(a.amountKop))}
        />
      ))}
    </List>
  );
}

function ConnectForm({
  fakeAvailable,
  onDone,
}: {
  fakeAvailable: boolean;
  onDone: (v: OrgOnlinePay) => void;
}) {
  const [shopId, setShopId] = useState("");
  const [secret, setSecret] = useState("");
  const connect = useMutation({
    mutationFn: connectOrgOnlinePay,
    onSuccess: (data) => {
      setSecret("");
      onDone(data);
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (shopId.trim() === "" || secret.trim() === "") return;
    connect.mutate({ provider: "yookassa", shopId: shopId.trim(), secret: secret.trim() });
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-lg">
      <Field label={S.shopId} hint={S.shopIdHint}>
        <Input
          name="shopId"
          inputMode="numeric"
          autoComplete="off"
          value={shopId}
          onChange={(e) => setShopId(e.target.value)}
        />
      </Field>
      <Field label={S.secret} hint={S.secretHint}>
        <Input
          name="secret"
          type="password"
          autoComplete="new-password"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
        />
      </Field>
      <p className="text-small text-mute">{S.fee}</p>
      {connect.isError ? <FormAlert>{failureText(connect.error, 0)}</FormAlert> : null}
      <Button type="submit" disabled={connect.isPending} className="w-full">
        {connect.isPending ? <Spinner /> : null}
        {connect.isPending ? S.connecting : S.connect}
      </Button>
      {fakeAvailable ? (
        <Button
          type="button"
          variant="soft"
          disabled={connect.isPending}
          onClick={() => connect.mutate({ provider: "fake", shopId: "demo" })}
        >
          {S.connectFake}
        </Button>
      ) : null}
    </form>
  );
}

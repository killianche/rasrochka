// «Сотрудники» (E1.8, 08 §2.2, D-082): кто работает в магазине, приглашение по
// номеру с ролью, смена роли, отключение доступа. Только владелец (staff.manage,
// раздел — access/sections.ts). Роли, что каждая может, сроки и лимиты —
// packages/rules (STAFF, ORG_ACTIONS), слова — packages/texts (t.staff,
// t.domain.role, t.domain.actionPhrase). Решает база (0025): последний
// владелец, лимит в сутки, «было / стало» в аудите.
import { canOrg, DISPLAY_NAME, type OrgRole, STAFF, STAFF_INVITABLE_ROLES } from "@rasrochka/rules";
import { formatDate, formatDayMonth, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  changeStaffRole,
  disableStaffMember,
  revokeInvite,
  type StaffMember,
  type StaffRole,
  sendStaffInvite,
  staffKey,
  staffQueryOptions,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { ModalDialog } from "@/components/modal-dialog";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { Button } from "@/components/ui/button";
import { Radio, Select, TextField } from "@/components/ui/field";
import { UserPlus } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { FormAlert } from "@/features/auth/form-alert";
import { PhoneField } from "@/features/auth/phone-field";
import { NoAccess } from "@/features/sections/no-access";
import { isMobileNational, toE164 } from "@/lib/phone";
import { cn } from "@/lib/utils";

const S = t.staff;
const errorText = (e: unknown) =>
  e instanceof ApiFailure ? e.message : e ? t.common.somethingWrongRetry : null;

/** Что роль может — по матрице прав, фразами каталога. */
const canList = (role: OrgRole) =>
  STAFF.roleSummaryActions.filter((a) => canOrg(role, a)).map((a) => t.domain.actionPhrase[a]);

export function StaffPage() {
  if (!useCan("staff.manage")) return <NoAccess section={sectionById("staff")} />;
  return <Staff />;
}

function Staff() {
  const staff = useQuery(staffQueryOptions());
  // Цикл 13: одна главная кнопка. Сотрудники уже есть — форма приглашения за
  // «Пригласить сотрудника»; в первый день (только владелец) — открыта сразу.
  const [inviting, setInviting] = useState<boolean | null>(null);
  const firstDay = staff.data !== undefined && staff.data.members.length <= 1;
  const showForm = inviting ?? firstDay;
  return (
    <Page title={S.title}>
      <p className="text-body text-mute">{S.lead}</p>
      {showForm ? (
        <InviteForm />
      ) : staff.data !== undefined ? (
        <Button className="self-start" onClick={() => setInviting(true)}>
          <UserPlus className="size-icon-md" aria-hidden="true" />
          {S.invite.open}
        </Button>
      ) : null}
      {staff.data === undefined ? (
        staff.isError ? (
          <ErrorState
            error={staff.error}
            onRetry={() => void staff.refetch()}
            retrying={staff.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : (
        <>
          <Section title={S.members}>
            {staff.data.members.length <= 1 ? (
              <p className="p-lg text-small text-mute">{S.empty}</p>
            ) : null}
            {staff.data.members.map((m) => (
              <MemberRow key={m.userId} m={m} />
            ))}
          </Section>
          {staff.data.invites.length > 0 ? (
            <Section title={S.invites}>
              {staff.data.invites.map((i) => (
                <InviteRow
                  key={i.id}
                  id={i.id}
                  phone={i.phoneMasked}
                  role={i.role}
                  name={i.name}
                  until={i.expiresAt}
                />
              ))}
            </Section>
          ) : null}
        </>
      )}
    </Page>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md">
      <h2 id={id} className="text-heading">
        {title}
      </h2>
      <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">{children}</ul>
    </section>
  );
}

function InviteForm() {
  const queryClient = useQueryClient();
  const id = useId();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<StaffRole>(STAFF.defaultRole);
  const [tried, setTried] = useState(false);
  const phoneError =
    phone === ""
      ? S.invite.phoneRequired
      : phone.length < 10
        ? t.auth.phone.incomplete
        : !isMobileNational(phone)
          ? t.auth.phone.notMobile
          : null;
  const invite = useMutation({
    mutationFn: () =>
      sendStaffInvite({
        phone: toE164(phone),
        role,
        name: name.trim() === "" ? null : name.trim(),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: staffKey });
    },
  });
  const sentTo = phone.length === 10 ? S.phoneMask(toE164(phone)) : "";
  return (
    <section
      aria-labelledby={`${id}-t`}
      className="flex flex-col gap-lg rounded-lg bg-surface p-xl"
    >
      <h2 id={`${id}-t`} className="text-heading">
        {S.invite.title}
      </h2>
      <form
        className="flex flex-col gap-lg"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (phoneError === null && !invite.isPending) invite.mutate();
        }}
      >
        <div className="flex flex-col gap-xs">
          <Label htmlFor={`${id}-phone`}>{S.invite.phone}</Label>
          <PhoneField
            id={`${id}-phone`}
            value={phone}
            onValueChange={(v) => {
              setPhone(v);
              invite.reset();
            }}
            aria-invalid={tried && phoneError ? true : undefined}
          />
          {tried && phoneError ? <FormAlert live={false}>{phoneError}</FormAlert> : null}
        </div>
        <TextField
          id={`${id}-name`}
          label={S.invite.name}
          optional
          hint={S.invite.nameHint}
          value={name}
          onChange={setName}
          maxLength={DISPLAY_NAME.max}
          autoComplete="off"
        />
        <fieldset className="flex flex-col gap-sm">
          <legend className="mb-xs text-small-strong">{S.invite.role}</legend>
          {STAFF_INVITABLE_ROLES.map((r) => (
            <label
              key={r}
              className={cn(
                "flex min-h-touch cursor-pointer items-start gap-md rounded-md border p-lg has-focus-visible:ring-2 has-focus-visible:ring-brand",
                role === r ? "border-brand bg-brand-soft" : "border-outline bg-canvas",
              )}
            >
              <Radio
                name={`${id}-role`}
                className="mt-xxs size-icon-md accent-brand"
                checked={role === r}
                onChange={() => setRole(r)}
              />
              <span className="flex flex-col gap-xxs">
                <span className="text-body-strong">{t.domain.role[r]}</span>
                <span className="text-small text-mute">
                  {canList(r).length > 0
                    ? `${S.canTitle}: ${canList(r).join(", ")}`
                    : t.domain.actionPhrase["contracts.view"]}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {invite.isSuccess ? (
          <p className="text-body" role="status">
            {invite.data.again ? S.invite.again(sentTo) : S.invite.sent(sentTo)}
          </p>
        ) : null}
        {invite.error ? <FormAlert>{errorText(invite.error)}</FormAlert> : null}
        <Button
          type="submit"
          disabled={invite.isPending}
          className="w-full sm:w-auto sm:self-start"
        >
          {invite.isPending ? <Spinner /> : null}
          {invite.isPending ? S.invite.sending : S.invite.submit}
        </Button>
      </form>
    </section>
  );
}

function MemberRow({ m }: { m: StaffMember }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const name = m.name ?? S.noName;
  const refresh = () => queryClient.invalidateQueries({ queryKey: staffKey });
  const role = useMutation({
    mutationFn: (next: StaffRole) => changeStaffRole(m.userId, next),
    onSuccess: refresh,
  });
  const editable = m.role !== "owner" && m.status === "active" && !m.isMe;
  return (
    <li className="flex flex-col gap-md border-b border-hairline px-lg py-md last:border-b-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-xxs">
        <span className="text-body-strong">
          {name}
          {m.isMe ? <span className="text-small text-mute"> · {S.me}</span> : null}
        </span>
        <span className="text-small text-mute tabular">
          {[
            m.phoneMasked,
            S.since(formatDate(m.since)),
            m.status === "active" ? null : S.status[m.status],
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {role.error ? <FormAlert>{errorText(role.error)}</FormAlert> : null}
      </div>
      {editable ? (
        <div className="flex flex-wrap items-center gap-sm">
          <label className="sr-only" htmlFor={`role-${m.userId}`}>
            {`${S.changeRole}: ${name}`}
          </label>
          <Select
            id={`role-${m.userId}`}
            value={m.role}
            disabled={role.isPending}
            onChange={(e) => role.mutate(e.target.value as StaffRole)}
          >
            {STAFF_INVITABLE_ROLES.map((r) => (
              <option key={r} value={r}>
                {t.domain.role[r]}
              </option>
            ))}
          </Select>
          <Button variant="ghost" onClick={() => setConfirming(true)}>
            {S.disable}
          </Button>
        </div>
      ) : (
        <span className="text-small text-mute">
          {t.domain.role[m.role]}
          {m.role === "owner" && !m.isMe ? ` · ${S.ownerFixed}` : ""}
        </span>
      )}
      {confirming ? <DisableDialog m={m} onClose={() => setConfirming(false)} /> : null}
    </li>
  );
}

function DisableDialog({ m, onClose }: { m: StaffMember; onClose: () => void }) {
  const queryClient = useQueryClient();
  const off = useMutation({
    mutationFn: () => disableStaffMember(m.userId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: staffKey });
      onClose();
    },
  });
  return (
    <ModalDialog title={S.disableTitle(m.name ?? m.phoneMasked)} onClose={onClose}>
      {() => (
        <div className="flex flex-col gap-lg">
          <p className="text-body">{S.disableText}</p>
          {off.error ? <FormAlert>{errorText(off.error)}</FormAlert> : null}
          <div className="flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button variant="danger" disabled={off.isPending} onClick={() => off.mutate()}>
              {off.isPending ? <Spinner /> : null}
              {S.disableConfirm}
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}

function InviteRow({
  id,
  phone,
  role,
  name,
  until,
}: {
  id: string;
  phone: string;
  role: OrgRole;
  name: string | null;
  until: string;
}) {
  const queryClient = useQueryClient();
  const revoke = useMutation({
    mutationFn: () => revokeInvite(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
  return (
    <li className="flex flex-col gap-md border-b border-hairline px-lg py-md last:border-b-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-xxs">
        <span className="text-body-strong">{name ?? phone}</span>
        <span className="text-small text-mute tabular">
          {[name ? phone : null, t.domain.role[role], S.until(formatDayMonth(until))]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {revoke.error ? <FormAlert>{errorText(revoke.error)}</FormAlert> : null}
      </div>
      <Button variant="ghost" disabled={revoke.isPending} onClick={() => revoke.mutate()}>
        {S.revoke}
      </Button>
    </li>
  );
}

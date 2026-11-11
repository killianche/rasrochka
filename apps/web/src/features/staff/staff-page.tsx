// «Сотрудники» (E1.8, 08 §2.2, D-082): кто работает в магазине, приглашение по
// номеру с ролью, смена роли, отключение доступа. Только владелец (staff.manage,
// раздел — access/sections.ts). Роли, что каждая может, сроки и лимиты —
// packages/rules (STAFF, ORG_ACTIONS), слова — packages/texts (t.staff,
// t.domain.role, t.domain.actionPhrase). Решает база (0025): последний
// владелец, лимит в сутки, «было / стало» в аудите.
import { canOrg, DISPLAY_NAME, type OrgRole, STAFF, STAFF_INVITABLE_ROLES } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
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
import { type RowAction, RowMenu } from "@/components/row-menu";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { Avatar } from "@/components/ui/avatar";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Radio, TextField } from "@/components/ui/field";
import { UserCheck, UserPlus, UserX, X } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/ui/status-pill";
import { Tag } from "@/components/ui/tag";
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
  // Цикл 15: вводного абзаца нет — что делать, говорит сама кнопка «Пригласить»
  // (единственная залитая на экране); в строках сотрудников — одно меню «⋯».
  return (
    <Page title={S.title}>
      <div className="flex flex-col gap-xl">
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
      </div>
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
      <ul className="card list-rows flex flex-col overflow-hidden">{children}</ul>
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
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-lg card p-xl">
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
        <RoleChoice name={`${id}-role`} value={role} onChange={setRole} legend={S.invite.role} />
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

/** Роли с тем, что каждая может, — в приглашении и в листе «Сменить роль». */
function RoleChoice({
  name,
  value,
  onChange,
  legend,
}: {
  name: string;
  value: StaffRole;
  onChange: (role: StaffRole) => void;
  legend: string;
}) {
  return (
    <fieldset className="flex flex-col gap-sm">
      <legend className="mb-xs text-small-strong">{legend}</legend>
      {STAFF_INVITABLE_ROLES.map((r) => (
        <label
          key={r}
          className={cn(
            "flex min-h-touch cursor-pointer items-start gap-md rounded-md border p-lg has-focus-visible:ring-2 has-focus-visible:ring-brand",
            value === r ? "border-brand bg-brand-soft" : "border-hairline bg-surface",
          )}
        >
          <Radio
            name={name}
            className="mt-xxs size-icon-md accent-brand"
            checked={value === r}
            onChange={() => onChange(r)}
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
  );
}

function MemberRow({ m }: { m: StaffMember }) {
  const [confirming, setConfirming] = useState(false);
  const [changing, setChanging] = useState(false);
  const name = m.name ?? S.noName;
  // Права строки — как были: владельца, себя и неактивных не меняем (база тоже не даст).
  const editable = m.role !== "owner" && m.status === "active" && !m.isMe;
  const menu: RowAction[] = editable
    ? [
        {
          key: "role",
          label: S.changeRoleAction,
          icon: UserCheck,
          onSelect: () => setChanging(true),
        },
        {
          key: "disable",
          label: S.disable,
          icon: UserX,
          onSelect: () => setConfirming(true),
        },
      ]
    : [];
  return (
    // Редизайн 10.11.2026 (§5.1 «Сотрудники»): аватар, имя, роль — бейджем; телефон и
    // пометки — тихой строкой без цепочки «a · b · c».
    <li className="relative flex min-h-row-lg items-center gap-md px-lg py-md">
      <Avatar name={name} tone={m.isMe ? "good" : "neutral"} />
      <div className="flex min-w-0 flex-1 flex-col gap-xxs">
        <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs">
          <span className="text-body-strong wrap-break-word">{name}</span>
          <Tag tone={m.role === "owner" ? "brand" : "mute"}>{t.domain.role[m.role]}</Tag>
          {m.isMe ? <span className="text-small text-mute">{S.me}</span> : null}
        </span>
        <span className="flex flex-wrap gap-x-md text-small text-mute tabular">
          {m.phoneMasked ? <span>{m.phoneMasked}</span> : null}
          {m.role === "owner" && !m.isMe ? <span>{S.ownerFixed}</span> : null}
          {m.status === "active" ? null : <span>{S.status[m.status]}</span>}
        </span>
      </div>
      <RowMenu who={name} actions={menu} />
      {changing ? <RoleSheet m={m} name={name} onClose={() => setChanging(false)} /> : null}
      {confirming ? <DisableDialog m={m} onClose={() => setConfirming(false)} /> : null}
    </li>
  );
}

/** «Сменить роль» (цикл 15): те же роли, что в приглашении, и одна кнопка «Сохранить». */
function RoleSheet({ m, name, onClose }: { m: StaffMember; name: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const id = useId();
  const [next, setNext] = useState<StaffRole>(m.role as StaffRole);
  const role = useMutation({
    mutationFn: () => changeStaffRole(m.userId, next),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: staffKey });
      onClose();
    },
  });
  return (
    <BottomSheet title={S.roleSheetTitle(name)} onClose={onClose}>
      <form
        className="flex flex-col gap-lg"
        onSubmit={(e) => {
          e.preventDefault();
          if (next === m.role) onClose();
          else if (!role.isPending) role.mutate();
        }}
      >
        <RoleChoice name={`${id}-role`} value={next} onChange={setNext} legend={S.invite.role} />
        {role.error ? <FormAlert>{errorText(role.error)}</FormAlert> : null}
        <Button type="submit" disabled={role.isPending} className="w-full">
          {role.isPending ? <Spinner /> : null}
          {role.isPending ? t.common.saving : t.common.save}
        </Button>
      </form>
    </BottomSheet>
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
  const who = name ?? phone;
  return (
    <li className="relative flex min-h-row-lg items-center gap-md px-lg py-md">
      <Avatar name={who} />
      <div className="flex min-w-0 flex-1 flex-col gap-xxs">
        <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs">
          <span className="text-body-strong wrap-break-word">{who}</span>
          <Tag tone="mute">{t.domain.role[role]}</Tag>
        </span>
        <span className="flex flex-wrap items-center gap-x-md gap-y-xxs text-small text-mute tabular">
          {name ? <span>{phone}</span> : null}
          <StatusPill kind="org" status="pending" label={S.until(formatDayMonth(until))} />
        </span>
        {revoke.error ? <FormAlert>{errorText(revoke.error)}</FormAlert> : null}
      </div>
      <RowMenu
        who={who}
        actions={[
          {
            key: "revoke",
            label: S.revoke,
            icon: X,
            disabled: revoke.isPending,
            onSelect: () => revoke.mutate(),
          },
        ]}
      />
    </li>
  );
}

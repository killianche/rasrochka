// «Вас пригласили в «…» продавцом» (E1.8): человек вошёл по номеру, на который
// владелец прислал приглашение, — до выбора магазина и до «Зарегистрировать
// магазин». «Принять» — сразу в этот магазин; «Отказаться» — приглашение
// закрыто; «Позже» — только у того, кто уже работает в другом магазине.
import { t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  answerInvite,
  type Me,
  type MyInvite,
  meQueryOptions,
  myInvitesKey,
  myInvitesQueryOptions,
  selectOrg,
} from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { AuthLayout, StepHeader } from "@/features/auth/auth-layout";
import { FormAlert } from "@/features/auth/form-alert";

const I = t.staff.invited;
const LATER = "rasrochka.invitesLater";

export function InviteGate({ me, children }: { me: Me; children: React.ReactNode }) {
  const enabled = me.platformRole === null;
  const invites = useQuery({ ...myInvitesQueryOptions(), enabled });
  const [later, setLater] = useState(() => sessionStorage.getItem(LATER) === "1");
  const items = invites.data?.items ?? [];
  if (!enabled || later || items.length === 0) return children;
  const canLater = me.orgs.some((o) => o.status !== "blocked");
  return (
    <AuthLayout>
      <div className="flex flex-col gap-xl">
        {items.map((i) => (
          <InviteCard key={i.id} invite={i} />
        ))}
        {canLater ? (
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => {
              sessionStorage.setItem(LATER, "1");
              setLater(true);
            }}
          >
            {I.later}
          </Button>
        ) : null}
      </div>
    </AuthLayout>
  );
}

function InviteCard({ invite }: { invite: MyInvite }) {
  const queryClient = useQueryClient();
  const answer = useMutation({
    mutationFn: async (accept: boolean) => {
      const r = await answerInvite(invite.id, accept);
      // Принял — сразу в этот магазин (у вкладки свой выбранный магазин, D-078).
      if (accept) await selectOrg(r.orgId);
      return r;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: myInvitesKey });
      await queryClient.invalidateQueries({ queryKey: meQueryOptions().queryKey });
    },
  });
  return (
    <div className="flex flex-col gap-lg">
      <StepHeader title={I.title}>
        {I.text(invite.orgName, invite.role, invite.invitedByName)}
      </StepHeader>
      {answer.error ? (
        <FormAlert>
          {answer.error instanceof ApiFailure ? answer.error.message : t.common.somethingWrongRetry}
        </FormAlert>
      ) : null}
      <div className="flex flex-wrap gap-sm">
        <Button disabled={answer.isPending} onClick={() => answer.mutate(true)}>
          {answer.isPending && answer.variables ? <Spinner /> : null}
          {answer.isPending && answer.variables ? I.accepting : I.accept}
        </Button>
        <Button variant="ghost" disabled={answer.isPending} onClick={() => answer.mutate(false)}>
          {I.decline}
        </Button>
      </div>
    </div>
  );
}

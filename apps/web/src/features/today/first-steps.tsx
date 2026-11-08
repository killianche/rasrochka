// «Первые шаги» нового магазина на «Сегодня» (разбор цикла 6, В-1; как список
// шагов на главной Stripe): условия → как вам платят → товары (по желанию) →
// клиент и договор. Галочки — по данным магазина (`setup` из /v1/org/today),
// шаги — только те, что этому сотруднику можно сделать (права из rules).
// Пропадает сам после первого оформленного договора.
import type { OrgAction } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { can } from "@/access/can";
import type { Me, Today } from "@/api/adapter";
import { Circle, CircleCheck } from "@/components/ui/icons";
import { useMe } from "@/features/shell/me-context";

const S = t.today.setup;

interface Step {
  done: boolean;
  title: string;
  hint: string;
  to: string;
  action: OrgAction;
  optional?: boolean;
}

/** Шаги, которые этому сотруднику можно сделать; пока нет договоров. Пусто — не показываем. */
export function firstStepsFor(me: Me, setup: Today["setup"]): Step[] {
  if (setup.contracts) return [];
  const all: Step[] = [
    {
      done: setup.tariffs,
      title: S.tariffs,
      hint: S.tariffsHint,
      to: "/tariffs",
      action: "tariffs.manage",
    },
    {
      done: setup.paymentDetails,
      title: S.paymentDetails,
      hint: S.paymentDetailsHint,
      to: "/payment-details",
      action: "org.paymentDetails.edit",
    },
    {
      done: setup.products,
      title: S.products,
      hint: S.productsHint,
      to: "/products/new",
      action: "products.edit",
      optional: true,
    },
    {
      done: setup.staff,
      title: S.staff,
      hint: S.staffHint,
      to: "/staff",
      action: "staff.manage",
      optional: true,
    },
    {
      done: setup.contracts,
      title: S.contract,
      hint: S.contractHint,
      to: "/contracts/new",
      action: "contracts.create",
    },
  ];
  return all.filter((s) => can(me, s.action));
}

export function FirstSteps({ setup }: { setup: Today["setup"] }) {
  const me = useMe();
  const id = useId();
  const steps = firstStepsFor(me, setup);
  if (steps.length === 0) return null;
  const left = steps.filter((s) => !s.done && !s.optional).length;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md rounded-lg bg-surface p-xl">
      <div className="flex flex-col gap-xxs">
        <h2 id={id} className="text-heading">
          {S.title}
        </h2>
        <p className="text-small text-mute">{S.lead(left)}</p>
      </div>
      <ol className="flex flex-col">
        {steps.map((s) => (
          <li key={s.to} className="border-b border-hairline last:border-b-0">
            <Link
              to={s.to}
              className="flex min-h-touch items-start gap-md py-md"
              aria-label={`${s.title}${s.done ? `. ${S.done}` : ""}`}
            >
              {s.done ? (
                <CircleCheck
                  className="mt-xxs size-icon-md shrink-0 text-brand"
                  aria-hidden="true"
                />
              ) : (
                <Circle className="mt-xxs size-icon-md shrink-0 text-mute" aria-hidden="true" />
              )}
              <span className="flex min-w-0 flex-col gap-xxs">
                <span className={s.done ? "text-body text-mute line-through" : "text-body-strong"}>
                  {s.title}
                  {s.optional ? (
                    <span className="text-small text-mute"> · {S.optional}</span>
                  ) : null}
                </span>
                {s.done ? null : <span className="text-small text-mute">{s.hint}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

// /dev/ui — витрина компонентов лёгкости веба (цикл 12), только в демо-сборке:
// пилюли всех статусов из STATUS_LOOK, иконки разделов и действий из общей
// карты, главная сумма, «Подробнее», лист снизу, пустое состояние и экран
// успеха с объёмной картинкой, весь набор картинок. Пара к /dev/ui
// приложения (packages/ui-native UiGallery). Примеры выдуманные.
import { ILLUSTRATION_NAMES, ILLUSTRATIONS } from "@rasrochka/illustrations";
import { ACTION_ICON, SECTION_ICON, STATUS_LISTS, type StatusKind } from "@rasrochka/rules";
import { useState } from "react";
import { Illustration } from "@/components/illustration";
import { EmptyState } from "@/components/states/empty-state";
import { ThemeSwitch } from "@/components/theme-switch";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import { Icon } from "@/components/ui/icon";
import { Inbox } from "@/components/ui/icons";
import { MoneyHero } from "@/components/ui/money-hero";
import { StatusPill } from "@/components/ui/status-pill";
import { SuccessScreen } from "@/components/ui/success-screen";

const NB = " ";

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-md">
      <h2 className="text-heading">{title}</h2>
      {children}
    </section>
  );
}

export function DevUiPage() {
  const [sheet, setSheet] = useState(false);
  const [kop, setKop] = useState(1_500_000n);
  return (
    <main className="mx-auto flex max-w-content flex-col gap-xxl px-lg py-xl">
      <div className="flex flex-wrap items-center justify-between gap-md">
        <h1 className="text-title">Компоненты веба</h1>
        <ThemeSwitch />
      </div>

      <Block title="Главная сумма">
        <div className="rounded-lg bg-surface p-lg">
          <MoneyHero
            label="К оплате сейчас"
            kop={kop}
            pill={<StatusPill kind="schedule" status="overdue" label={`Просрочка · 40${NB}дней`} />}
            sub={`Осталось всего 50${NB}414${NB}₽`}
          />
        </div>
        <Button variant="soft" className="self-start" onClick={() => setKop((v) => v + 600_000n)}>
          Новая сумма
        </Button>
      </Block>

      <Block title="Пилюли статусов">
        {(Object.keys(STATUS_LISTS) as StatusKind[]).map((kind) => (
          <div key={kind} className="flex flex-wrap gap-xs">
            {STATUS_LISTS[kind].map((s) => (
              <StatusPill key={s} kind={kind as "contract"} status={s as "active"} />
            ))}
          </div>
        ))}
      </Block>

      <Block title="Иконки разделов и действий">
        <div className="flex flex-wrap gap-lg text-mute">
          {Object.entries({ ...SECTION_ICON, ...ACTION_ICON }).map(([key, name]) => (
            <span key={key} className="flex items-center gap-xs text-small">
              <Icon name={name} size="md" className="text-ink" />
              {key}
            </span>
          ))}
        </div>
      </Block>

      <Block title="Подробнее и лист снизу">
        <Details hint="товары, документы, журнал">
          <p className="text-body">
            Цена товара 52{NB}990{NB}₽
          </p>
          <p className="text-body">
            Первый взнос 5{NB}299{NB}₽
          </p>
        </Details>
        <Button variant="outline" className="self-start" onClick={() => setSheet(true)}>
          <Icon name="ellipsis" size="md" /> Ещё
        </Button>
        {sheet ? (
          <BottomSheet title="Действия по договору" onClose={() => setSheet(false)}>
            <Button variant="soft">
              <Icon name="printer" size="md" /> Распечатать
            </Button>
            <Button variant="soft">
              <Icon name="bell" size="md" /> Напомнить
            </Button>
          </BottomSheet>
        ) : null}
      </Block>

      <Block title="Объёмные картинки">
        <ul className="flex flex-wrap gap-lg">
          {ILLUSTRATION_NAMES.map((name) => (
            <li
              key={name}
              className="flex w-28 flex-col items-center gap-xs text-center text-caption text-mute"
            >
              <Illustration name={name} />
              {ILLUSTRATIONS[name].what}
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Пустое состояние">
        <EmptyState
          icon={Inbox}
          art="bags"
          title="Клиентов пока нет"
          text="Добавьте первого — по номеру телефона и паспорту"
          action={<Button>Добавить клиента</Button>}
        />
      </Block>

      <Block title="Экран успеха">
        <div className="rounded-lg bg-surface">
          <SuccessScreen
            art="receipt"
            title="Платёж принят"
            text={`9${NB}000${NB}₽ · наличные`}
            onDone={() => undefined}
            next={
              <Button variant="link" className="text-center">
                Принять ещё
              </Button>
            }
          />
        </div>
      </Block>
    </main>
  );
}

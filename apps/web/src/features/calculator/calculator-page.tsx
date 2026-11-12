// «Калькулятор» у прилавка (этап 4 плана каталога, research/05 §1.4, §5.4,
// D-054): клиент спрашивает «сколько в месяц» — продавец вводит цену или
// находит товар и сразу видит крупно платёж, рядом цену товара, наценку и
// стоимость в рассрочку. Срок и взнос — ползунками прямо под платежом (цифра
// перетекает к новой сумме); «Подобрать под платёж» —
// когда клиент называет сумму, которую может платить. «Показать клиенту» —
// крупно и без служебного (без «%»), на весь экран. Считает ядро — той же
// функцией, что потом договор: названная сумма с договором не разойдётся.
import {
  CoreError,
  formatRub,
  lowestMonthly,
  type Quote,
  quoteAllTerms,
  quoteTariff,
  suggestOptions,
  tariffFromKop,
} from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useCan, useRoleCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type ProductDto,
  productQueryOptions,
  type TariffDto,
  tariffsQueryOptions,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { DownLabel } from "@/components/ui/down-label";
import { Input } from "@/components/ui/field";
import { Calculator, FileSignature, Maximize2, SlidersHorizontal } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { MoneyHero } from "@/components/ui/money-hero";
import { FormAlert } from "@/features/auth/form-alert";
import { encodeItems } from "@/features/contracts/contract-form";
import { applicableTariffs } from "@/features/products/from-payment";
import { parsePrice, rubles } from "@/features/products/product-form";
import { useMe } from "@/features/shell/me-context";
import { monthsWord } from "@/features/tariffs/words";
import { Chips, ProductPicker, parseDown } from "./fields";
import { DownSlider, TermSlider } from "./sliders";

const TARIFFS_PATH: string = sectionById("tariffs").path;

/** «45 990» → копейки; пусто или не число — null. */
const money = (text: string) => parsePrice(text);

export function CalculatorPage() {
  const tariffs = useQuery(tariffsQueryOptions());
  const search = useSearch({ strict: false }) as { product?: string };
  if (tariffs.isError && tariffs.data === undefined) {
    return (
      <Page title={t.sections.calculator.title}>
        <ErrorState
          error={tariffs.error}
          onRetry={() => void tariffs.refetch()}
          retrying={tariffs.isFetching}
        />
      </Page>
    );
  }
  if (tariffs.data === undefined) return <PageSkeleton />;
  const active = tariffs.data.filter((x) => x.isActive);
  if (active.length === 0) return <NoTariffs />;
  return (
    <Page title={t.sections.calculator.title} action={<SettingsLink />}>
      <CalculatorForm tariffs={active} productId={search.product} />
    </Page>
  );
}

/** Владельцу — в настройку условий: сроки, наценка, взнос (простые и подробные). */
function SettingsLink() {
  const isOwner = useRoleCan("tariffs.manage");
  if (!isOwner) return null;
  return (
    <Link to={TARIFFS_PATH} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      <SlidersHorizontal aria-hidden="true" />
      {t.calculator.settings}
    </Link>
  );
}

function NoTariffs() {
  // Ссылку на настройку условий видит тот, кто их настраивает.
  const isOwner = useRoleCan("tariffs.manage");
  return (
    <StateCard
      icon={Calculator}
      art="abacus"
      title={t.calculator.noTariffs.title}
      titleLevel={1}
      action={
        isOwner ? (
          <Link to={TARIFFS_PATH} className={buttonVariants({ variant: "primary" })}>
            {t.domain.installment.setupTariffs}
          </Link>
        ) : null
      }
    >
      <p>
        {t.calculator.noTariffs.text}
        {isOwner ? "" : ` ${t.domain.installment.whoSetsTariffs()}`}
      </p>
    </StateCard>
  );
}

/** Наименьший платёж — с какими условиями и сроком (как «от X» в каталоге). */
function bestStart(tariffs: TariffDto[], price: bigint): { tariffId: string; term: number } | null {
  let best: { tariffId: string; term: number; regular: bigint } | null = null;
  for (const item of tariffs) {
    const low = lowestMonthly(tariffFromKop(item), price);
    if (low && (best === null || low.regular < best.regular)) {
      best = { tariffId: item.id, term: low.termMonths, regular: low.regular };
    }
  }
  return best && { tariffId: best.tariffId, term: best.term };
}

function CalculatorForm({ tariffs, productId }: { tariffs: TariffDto[]; productId?: string }) {
  const [priceText, setPriceText] = useState("");
  const [product, setProduct] = useState<ProductDto | null>(null);
  const [tariffId, setTariffId] = useState<string | null>(null);
  const [term, setTerm] = useState<number | null>(null);
  const [downText, setDownText] = useState("");
  const [showClient, setShowClient] = useState(false);
  const canIssue = useCan("contracts.create");

  // Открыли из карточки товара — товар уже выбран.
  const linked = useQuery({ ...productQueryOptions(productId ?? ""), enabled: Boolean(productId) });
  const linkedId = useRef<string | null>(null);
  useEffect(() => {
    if (linked.data && linkedId.current !== linked.data.id) {
      linkedId.current = linked.data.id;
      choose(linked.data);
    }
  });

  const price = money(priceText);
  const priceKop = price === null ? null : BigInt(price);
  const applicable =
    price === null ? [] : applicableTariffs(tariffs, price, product?.tariffIds ?? []);
  const start = priceKop === null ? null : bestStart(applicable, priceKop);
  const tariff =
    applicable.find((x) => x.id === tariffId) ??
    applicable.find((x) => x.id === start?.tariffId) ??
    applicable[0];
  const core = tariff ? tariffFromKop(tariff) : null;
  const options =
    core && priceKop !== null ? quoteAllTerms(core, priceKop).filter((o) => o.ok) : [];
  const termNow =
    options.find((o) => o.termMonths === term)?.termMonths ??
    (tariff?.id === start?.tariffId ? start?.term : undefined) ??
    options[0]?.termMonths;
  const down = downText.trim() === "" ? null : parseDown(downText);
  const base = options.find((o) => o.termMonths === termNow);
  const minDown = base?.ok ? base.quote.minDown : 0n;
  const maxDown = base?.ok ? base.quote.maxDown : 0n;
  let quote: Quote | null = null;
  let downError: string | null = null;
  if (core && priceKop !== null && termNow !== undefined) {
    if (downText.trim() !== "" && down === null) downError = t.calculator.down.invalid;
    else if (down !== null && (BigInt(down) < minDown || BigInt(down) > maxDown)) {
      downError = t.calculator.down.outOfRange(formatRub(minDown), formatRub(maxDown));
    } else {
      try {
        quote = quoteTariff(core, {
          price: priceKop,
          termMonths: termNow,
          ...(down === null ? {} : { down: BigInt(down) }),
        });
      } catch (error) {
        // Ядро объясняет словами (например, взнос равен цене) — не роняем экран.
        if (!(error instanceof CoreError)) throw error;
        downError = error.message;
      }
    }
  }

  // Пока взнос вписывают («1», «15», «150»…), сумма бывает вне границ: платёж
  // держим прошлый, приглушённо — карточка не прыгает, цифра не считает с нуля.
  const lastQuote = useRef<Quote | null>(null);
  if (quote) lastQuote.current = quote;
  const held = quote === null && downError !== null ? lastQuote.current : null;

  function choose(next: ProductDto) {
    setProduct(next);
    setPriceText(rubles(next.priceKop));
    setDownText("");
  }

  const noInstallment = product !== null && !product.installmentEnabled;
  const priceChanged = product !== null && price !== null && price !== product.priceKop;

  return (
    // Узкий экран: цена → платёж → срок и взнос → подбор (платёж виден сразу).
    // Широкий: слева ввод, справа платёж на всю высоту.
    <div className="grid items-start gap-lg lg:grid-cols-calculator lg:gap-x-xl">
      <section className="flex min-w-0 flex-col gap-lg card p-xl lg:col-start-1">
        <div className="flex flex-col gap-sm">
          <Label htmlFor="calc-price">{t.calculator.price.label}</Label>
          <Input
            id="calc-price"
            autoFocus
            inputMode="numeric"
            autoComplete="off"
            value={priceText}
            onChange={(e) => {
              setPriceText(e.target.value);
              setDownText("");
            }}
            aria-invalid={priceText.trim() !== "" && price === null ? true : undefined}
            aria-describedby="calc-price-hint"
            className="text-heading tabular"
          />
          <div id="calc-price-hint">
            {priceText.trim() !== "" && price === null ? (
              <FormAlert live={false}>{t.calculator.price.invalid}</FormAlert>
            ) : productId && !product && linked.isError ? (
              <FormAlert live={false}>{t.calculator.price.productNotFound}</FormAlert>
            ) : productId && !product && linked.isFetching ? (
              <p className="text-small text-mute">{t.calculator.price.productLoading}</p>
            ) : priceChanged ? (
              <p className="text-small text-mute tabular">
                {t.calculator.price.catalogPrice(formatRub(BigInt(product.priceKop)))}
              </p>
            ) : (
              <p className="text-small text-mute">{t.calculator.price.hint}</p>
            )}
          </div>
        </div>
        <ProductPicker product={product} onPick={choose} onClear={() => setProduct(null)} />
      </section>

      {/* Сразу после цены — и на экране телефона, и для клавиатуры и VoiceOver. */}
      <aside
        aria-label={t.domain.installment.monthly}
        className="row-start-2 flex flex-col gap-lg card p-xl lg:sticky lg:top-xl lg:col-start-2 lg:row-span-3 lg:row-start-1"
      >
        <LiveSummary quote={quote} />
        <Result
          price={price}
          quote={quote}
          held={held}
          noInstallment={noInstallment}
          outOfTerms={price !== null && applicable.length === 0}
          tariff={tariff}
          controls={
            price !== null && !noInstallment && applicable.length > 0 && tariff ? (
              <div className="flex flex-col gap-lg">
                {applicable.length > 1 ? (
                  <Chips
                    legend={t.domain.installment.tariffsShort}
                    items={applicable.map((x) => ({ key: x.id, label: x.name }))}
                    value={tariff.id}
                    onChange={(id) => {
                      setTariffId(id);
                      setTerm(null);
                      setDownText("");
                    }}
                  />
                ) : null}
                {termNow !== undefined ? (
                  <TermSlider
                    terms={options.map((o) => o.termMonths)}
                    value={termNow}
                    onChange={setTerm}
                  />
                ) : null}
                <DownSlider
                  value={downText}
                  onChange={setDownText}
                  error={downError}
                  minDown={minDown}
                  maxDown={maxDown}
                />
              </div>
            ) : null
          }
        />
        {quote && tariff ? (
          <Button onClick={() => setShowClient(true)} className="w-full">
            <Maximize2 aria-hidden="true" />
            {t.calculator.showClient}
          </Button>
        ) : null}
        {quote && tariff && canIssue ? (
          <Link
            to="/contracts/new"
            search={{
              ...(product
                ? {
                    items: encodeItems([
                      {
                        productId: product.id,
                        name: product.title,
                        serial: null,
                        qty: 1,
                        unitPriceKop: Number(quote.price),
                      },
                    ]),
                  }
                : {}),
              tariff: tariff.id,
              term: quote.termMonths,
              down: Number(quote.down),
              step: "client",
            }}
            className={buttonVariants({ variant: "outline", className: "w-full" })}
          >
            <FileSignature aria-hidden="true" />
            {t.calculator.issue}
          </Link>
        ) : null}
      </aside>

      {price !== null && !noInstallment && tariff && core ? (
        <Suggest
          onPick={(termMonths, downKop) => {
            setTerm(termMonths);
            setDownText(rubles(Number(downKop)));
          }}
          run={(desired) => suggestOptions(core, priceKop as bigint, desired)}
        />
      ) : null}

      {showClient && quote && tariff ? (
        <ClientView
          quote={quote}
          title={product?.title ?? null}
          tariffName={tariff.name}
          guarantors={tariff.guarantorsRequired}
          onClose={() => setShowClient(false)}
        />
      ) : null}
    </div>
  );
}

/** Платёж крупно: «7 250 ₽ в месяц», «× 5 и последний 7 165 ₽». */
function paymentsLine(q: Quote): string {
  const n = q.termMonths;
  if (q.last === q.regular)
    return t.calculator.paymentsEqual(n, paymentsWord(n), formatRub(q.regular));
  return t.calculator.paymentsLast(n, paymentsWord(n), formatRub(q.regular), formatRub(q.last));
}

const paymentsWord = t.domain.installment.payments;

function Result({
  price,
  quote,
  held,
  noInstallment,
  outOfTerms,
  tariff,
  controls,
}: {
  price: number | null;
  quote: Quote | null;
  /** Прошлый верный расчёт, пока взнос вписывают. */
  held: Quote | null;
  noInstallment: boolean;
  outOfTerms: boolean;
  tariff: TariffDto | undefined;
  /** Срок и взнос — сразу под платежом, чтобы видеть, как он меняется. */
  controls: ReactNode;
}) {
  // Ссылку на настройку условий видит тот, кто их настраивает.
  const isOwner = useRoleCan("tariffs.manage");
  if (price === null) {
    return <p className="text-body text-mute">{t.calculator.result.enterPrice}</p>;
  }
  if (noInstallment) {
    return <p className="text-body">{t.calculator.result.payNow}</p>;
  }
  if (outOfTerms) {
    return (
      <p className="text-body">
        {t.calculator.result.noTerms(formatRub(BigInt(price)))}{" "}
        {isOwner ? (
          <Link to={TARIFFS_PATH} className="text-brand underline-offset-4 hover:underline">
            {t.calculator.result.changeTariffs}
          </Link>
        ) : (
          t.domain.installment.whoSetsTariffs()
        )}
      </p>
    );
  }
  if (quote === null) {
    return (
      <div className="flex flex-col gap-lg">
        {held ? (
          <MoneyHero
            label={t.domain.installment.monthly}
            kop={held.regular}
            sub={t.calculator.result.checkDown}
            className="opacity-60"
          />
        ) : (
          <p className="text-body text-mute">{t.calculator.result.checkDown}</p>
        )}
        {controls}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-lg">
      <MoneyHero
        label={t.domain.installment.monthly}
        kop={quote.regular}
        sub={paymentsLine(quote)}
      />
      {controls}
      <dl className="flex flex-col divide-y divide-hairline text-body tabular">
        <Row label={t.domain.installment.price} value={formatRub(quote.price)} />
        <Row label={t.domain.installment.downPayment} value={formatRub(quote.down)} down />
        <Row label={t.domain.installment.markupTotal} value={formatRub(quote.markup)} />
        <Row label={t.calculator.result.total} value={formatRub(quote.total)} strong />
      </dl>
      {tariff && tariff.guarantorsRequired > 0 ? (
        <FormAlert tone="info">
          {t.calculator.result.guarantor(tariff.guarantorsRequired)}
        </FormAlert>
      ) : null}
      <p className="text-small text-mute">{t.domain.installment.byTariff(tariff?.name ?? "")}</p>
    </div>
  );
}

/** Для экранного диктора — одна короткая строка после паузы ввода, а не вся карточка. */
function LiveSummary({ quote }: { quote: Quote | null }) {
  const text = quote
    ? t.calculator.live(formatRub(quote.regular), quote.termMonths, monthsWord(quote.termMonths))
    : "";
  const [said, setSaid] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSaid(text), 500);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <p className="sr-only" aria-live="polite" aria-atomic="true">
      {said}
    </p>
  );
}

function Row({
  label,
  value,
  strong = false,
  down = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  /** Строка первого взноса — своим видом (D-103). */
  down?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-md py-sm">
      <dt className="text-mute">{down ? <DownLabel>{label}</DownLabel> : label}</dt>
      <dd className={strong ? "text-body-strong" : ""}>{value}</dd>
    </div>
  );
}

/** «Подобрать под платёж»: клиент называет, сколько может платить в месяц. */
function Suggest({
  run,
  onPick,
}: {
  run: (desired: bigint) => Array<{ termMonths: number; quote: Quote }>;
  onPick: (termMonths: number, down: bigint) => void;
}) {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState<bigint | null>(null);
  const desired = money(text);
  const options = asked === null ? [] : run(asked);
  return (
    <section className="flex flex-col gap-md card p-xl">
      <div className="flex flex-col gap-xxs">
        <h2 className="text-heading">{t.calculator.suggest.title}</h2>
        <p className="text-small text-mute">{t.calculator.suggest.lead}</p>
      </div>
      <form
        className="flex flex-wrap items-end gap-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (desired !== null) setAsked(BigInt(desired));
        }}
      >
        <div className="flex min-w-desired flex-1 flex-col gap-sm">
          <Label htmlFor="calc-desired">{t.calculator.suggest.label}</Label>
          <Input
            id="calc-desired"
            inputMode="numeric"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAsked(null);
            }}
            className="tabular"
          />
        </div>
        <Button type="submit" variant="outline" disabled={desired === null}>
          {t.calculator.suggest.submit}
        </Button>
      </form>
      {asked !== null ? (
        options.length === 0 ? (
          <p className="text-body" role="status">
            {t.calculator.suggest.none(formatRub(asked))}
          </p>
        ) : (
          <ul className="flex flex-col gap-sm" aria-label={t.calculator.suggest.options}>
            {options.map((o) => (
              <li key={o.termMonths}>
                <button
                  type="button"
                  onClick={() => onPick(o.termMonths, o.quote.down)}
                  className="flex min-h-touch w-full cursor-pointer flex-wrap items-center justify-between gap-x-md rounded-md bg-surface-2 px-lg py-sm text-left hover:bg-surface-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className="flex flex-col">
                    <span className="text-body-strong">
                      {t.calculator.suggest.option(
                        o.termMonths,
                        monthsWord(o.termMonths),
                        formatRub(o.quote.down),
                      )}
                    </span>
                    <span className="text-small text-mute tabular">
                      {t.calculator.suggest.markup(formatRub(o.quote.markup))}
                    </span>
                  </span>
                  <span className="text-body tabular">
                    {t.calculator.perMonth(formatRub(o.quote.regular))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}

/** Для клиента: крупно, без служебного; системное окно, Esc закрывает. */
function ClientView({
  quote,
  title,
  tariffName,
  guarantors,
  onClose,
}: {
  quote: Quote;
  title: string | null;
  tariffName: string;
  guarantors: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const store = useMe().activeOrg?.name ?? "";
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      opener?.focus();
    };
  }, []);
  const line = (label: string, value: string, down = false): ReactNode => (
    <div className="flex items-baseline justify-between gap-lg border-t border-hairline py-md">
      <dt className="text-mute">{down ? <DownLabel>{label}</DownLabel> : label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
  return (
    <dialog
      ref={dialog}
      aria-label={t.calculator.client.dialog}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-0 h-full max-h-none w-full max-w-none bg-sheet p-0 text-ink backdrop:bg-scrim"
    >
      {/* Покупатель смотрит через прилавок: на большом экране всё крупнее. */}
      <div className="mx-auto flex min-h-full max-w-client flex-col gap-xl px-xl py-xxl md:[zoom:1.3] xl:[zoom:1.5]">
        <div className="flex items-start justify-between gap-md">
          <div className="flex flex-col gap-xxs">
            <p className="text-body text-mute">
              {store}
              {store ? " · " : ""}
              {t.calculator.client.tariff(tariffName)}
            </p>
            {title ? <h2 className="text-title">{title}</h2> : null}
          </div>
          <Button variant="soft" onClick={onClose}>
            {t.common.close}
          </Button>
        </div>
        {/* Покупатель первым делом спрашивает «сколько сейчас и сколько потом» (Долями, Сплит). */}
        <div className="flex flex-col gap-xs">
          <p className="text-heading text-mute">
            {t.calculator.client.monthly(quote.termMonths, monthsWord(quote.termMonths))}
          </p>
          <p className="text-display tabular">{formatRub(quote.regular)}</p>
          <p className="text-heading tabular">{paymentsLine(quote)}</p>
          <p className="text-heading tabular">
            {quote.down > 0n
              ? t.calculator.client.downToday(formatRub(quote.down))
              : t.calculator.client.noDown}
          </p>
        </div>
        <dl className="flex flex-col text-heading">
          {line(t.domain.installment.price, formatRub(quote.price))}
          {line(t.domain.installment.downPayment, formatRub(quote.down), true)}
          {line(t.domain.installment.markupTotal, formatRub(quote.markup))}
          {line(t.calculator.result.total, formatRub(quote.total))}
        </dl>
        {guarantors > 0 ? (
          <p className="text-body">
            {guarantors === 1
              ? t.calculator.client.oneGuarantor
              : t.calculator.client.guarantors(guarantors)}
          </p>
        ) : null}
        <p className="text-body text-mute">{t.calculator.client.fixedPrice}</p>
      </div>
    </dialog>
  );
}

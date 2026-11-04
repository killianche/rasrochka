// «Загрузить из Excel» (этап 3 плана каталога, research/05 §1.2, §7, D-056):
// файл → колонки (только если мы не узнали их сами) → проверка с цифрами и
// «что исправить» → готово с «Отменить загрузку» на 24 часа. Ничего не пишется
// в каталог до «Загрузить N товаров»; загрузка идёт на сервере — вкладку
// можно закрыть. Одно главное действие на каждом шаге.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  FileSpreadsheet,
  Info,
  Lock,
  RotateCcw,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { sectionById } from "@/access/sections";
import {
  cancelImport,
  downloadExport,
  downloadImportErrors,
  downloadTemplate,
  IMPORT_FILE_MAX_BYTES,
  type ImportDto,
  type ImportField,
  importQueryOptions,
  importsQueryOptions,
  invalidateProducts,
  runImport,
  saveImportMapping,
  uploadProductsFile,
} from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { useMe } from "@/features/shell/me-context";
import { useOrgWritable } from "@/features/shell/pending-org-notice";
import { productsWord } from "./words";

export const IMPORT_ACCEPT = ".xlsx,.xls,.ods,.csv,.txt";

/** Поля в словах магазина — для шага «Колонки». */
export const FIELD_LABEL: Record<ImportField, string> = {
  title: "Название",
  price: "Цена",
  sku: "Артикул",
  barcode: "Штрихкод",
  stock: "Наличие",
  installment: "Рассрочка",
  description: "Описание",
  photos: "Ссылки на фото",
};

const FIELDS = Object.keys(FIELD_LABEL) as ImportField[];

const nf = new Intl.NumberFormat("ru-RU");
const PRODUCTS_PATH: string = sectionById("products").path;

export function ImportPage({ id }: { id?: string }) {
  const role = useMe().activeOrg?.role;
  const writable = useOrgWritable();
  if (role === "owner" && !writable) {
    return (
      <StateCard
        icon={Lock}
        title="Магазин только для просмотра"
        titleLevel={1}
        action={
          <Link to={PRODUCTS_PATH} className={buttonVariants({ variant: "primary" })}>
            К товарам
          </Link>
        }
      >
        <p>Пока магазин отклонён или приостановлен, товары можно смотреть, но не загружать.</p>
      </StateCard>
    );
  }
  if (role !== "owner") {
    return (
      <StateCard
        icon={Lock}
        title="Загрузка файлом — у владельца"
        titleLevel={1}
        action={
          <Link to={PRODUCTS_PATH} className={buttonVariants({ variant: "primary" })}>
            К товарам
          </Link>
        }
      >
        <p>
          Загружать товары из Excel может только владелец магазина: это меняет много цен сразу.
          Добавить товар по одному можно в разделе «Товары».
        </p>
      </StateCard>
    );
  }
  return id === undefined ? <ImportFlow /> : <ExistingImport id={id} />;
}

function ExistingImport({ id }: { id: string }) {
  const query = useQuery(importQueryOptions(id));
  if (query.data) return <ImportFlow initial={query.data} />;
  if (query.isError) {
    return (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  return <PageSkeleton />;
}

function ImportFlow({ initial }: { initial?: ImportDto }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [current, setCurrent] = useState<ImportDto | null>(initial ?? null);
  const [editColumns, setEditColumns] = useState(false);
  const restart = () => {
    setCurrent(null);
    setEditColumns(false);
    void navigate({ to: "/products/import" });
  };
  // Проверку видно и после перезагрузки страницы: адрес — с номером загрузки.
  const loaded = (next: ImportDto) => {
    queryClient.setQueryData(importQueryOptions(next.id).queryKey, next);
    setCurrent(next);
    void navigate({
      to: "/products/import/$importId",
      params: { importId: next.id },
      replace: true,
    });
  };
  const step =
    current === null
      ? "file"
      : current.status !== "ready"
        ? "done"
        : current.needsMapping || editColumns
          ? "columns"
          : "check";
  // Новый шаг — фокус на его заголовок и одна строка для экранного диктора.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById(STEP_HEADING)?.focus();
  }, [step]);
  let body: ReactNode;
  if (current === null) body = <FileStep onLoaded={loaded} />;
  else if (step === "done") body = <DoneStep value={current} />;
  else if (current.needsMapping || editColumns)
    body = (
      <ColumnsStep
        value={current}
        onChecked={(next) => {
          setCurrent(next);
          setEditColumns(false);
        }}
        onRestart={restart}
      />
    );
  else
    body = (
      <CheckStep
        value={current}
        onDone={setCurrent}
        onColumns={() => setEditColumns(true)}
        onRestart={restart}
      />
    );
  return (
    <div className="flex flex-col gap-xl">
      <div className="rise flex flex-col gap-xs">
        <BackLink />
        <h1 className="text-title">Загрузить товары из Excel</h1>
      </div>
      <p className="sr-only" aria-live="polite">
        {STEP_NAME[step]}
      </p>
      <div className="flex flex-col gap-lg">{body}</div>
    </div>
  );
}

const STEP_HEADING = "import-step-heading";
const STEP_NAME = {
  file: "Шаг: выбор файла",
  columns: "Шаг: что в какой колонке",
  check: "Шаг: проверка файла",
  done: "Шаг: результат загрузки",
} as const;

/**
 * Заголовок шага — сюда переходит фокус при смене шага (диктор прочтёт его);
 * роль status на заголовке не ставим: она отняла бы у него роль заголовка.
 */
function StepHeading({ children }: { children: ReactNode }) {
  return (
    <h2 id={STEP_HEADING} tabIndex={-1} className="text-heading outline-none">
      {children}
    </h2>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <section className="flex flex-col gap-lg rounded-lg bg-surface p-xl">{children}</section>;
}

// ------------------------------------------------------------------ 1. файл

function FileStep({ onLoaded }: { onLoaded: (value: ImportDto) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation({ mutationFn: uploadProductsFile, onSuccess: onLoaded });
  const helper = useMutation({ mutationFn: (run: () => Promise<void>) => run() });
  const [tooBig, setTooBig] = useState(false);
  const pick = (files: FileList | File[] | null) => {
    const file = files?.[0];
    if (input.current) input.current.value = "";
    if (!file || upload.isPending) return;
    // Размер — до чтения: файл на 500 МБ по ошибке не читается в память.
    setTooBig(file.size > IMPORT_FILE_MAX_BYTES);
    if (file.size > IMPORT_FILE_MAX_BYTES) return;
    upload.mutate(file);
  };
  return (
    <>
      <Card>
        <label
          className="flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-md rounded-md border border-dashed border-outline bg-canvas p-xl text-center hover:bg-surface-pressed has-focus-visible:ring-2 has-focus-visible:ring-brand"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick([...e.dataTransfer.files]);
          }}
        >
          {upload.isPending ? (
            <Spinner />
          ) : (
            <FileSpreadsheet className="size-icon text-mute" aria-hidden="true" />
          )}
          <span id={STEP_HEADING} tabIndex={-1} className="text-heading outline-none">
            {upload.isPending ? "Проверяем файл…" : "Выберите файл Excel"}
          </span>
          <span className="text-body text-mute">
            {upload.isPending
              ? "Ничего не записываем — сначала покажем, что загрузится"
              : "Или перетащите его сюда. Подойдут .xlsx, .xls, .ods и .csv до 20 МБ"}
          </span>
          <input
            ref={input}
            type="file"
            accept={IMPORT_ACCEPT}
            className="sr-only"
            disabled={upload.isPending}
            onChange={(e) => pick(e.target.files)}
          />
        </label>
        {tooBig ? (
          <FormAlert>Файл больше 20 МБ. Разделите его на части и загрузите по очереди</FormAlert>
        ) : upload.isError ? (
          <FormAlert>{failureText(upload.error, 0) ?? "Файл не загрузился. Повторите"}</FormAlert>
        ) : null}
      </Card>
      <Card>
        <div className="flex flex-col gap-xs">
          <h2 className="text-heading">Как подготовить файл</h2>
          <p className="text-body text-mute">
            Нужны две колонки: <b className="text-ink">название</b> и{" "}
            <b className="text-ink">цена</b> при оплате сразу. Остальное — по желанию: артикул,
            наличие, рассрочка, штрихкод, описание, ссылки на фото. Наценку и сроки писать не нужно
            — они в ваших условиях рассрочки.
          </p>
        </div>
        <div className="flex flex-wrap gap-sm">
          <Button
            variant="soft"
            disabled={helper.isPending}
            onClick={() => helper.mutate(downloadTemplate)}
          >
            Скачать образец
          </Button>
          <Button
            variant="ghost"
            disabled={helper.isPending}
            onClick={() => helper.mutate(downloadExport)}
          >
            Выгрузить мои товары
          </Button>
        </div>
        <p className="text-small text-mute">
          Чтобы поменять цены у многих сразу: выгрузите товары, поправьте в Excel и загрузите
          обратно — обновятся те же товары по артикулу.
        </p>
        {helper.isError ? (
          <FormAlert>{failureText(helper.error, 0) ?? "Файл не скачался. Повторите"}</FormAlert>
        ) : null}
      </Card>
    </>
  );
}

// ------------------------------------------------------------------ 2. колонки

function ColumnsStep({
  value,
  onChecked,
  onRestart,
}: {
  value: ImportDto;
  onChecked: (next: ImportDto) => void;
  onRestart: () => void;
}) {
  const [fields, setFields] = useState<Array<ImportField | null>>(
    value.columns.map((c) => c.field),
  );
  const save = useMutation({
    mutationFn: () =>
      saveImportMapping(
        value.id,
        value.columns.map((c, i) => ({ index: c.index, field: fields[i] ?? null })),
      ),
    onSuccess: onChecked,
  });
  const has = (f: ImportField) => fields.includes(f);
  const missing = [
    ...(has("title") || has("sku") ? [] : ["колонку с названием"]),
    ...(has("price") || has("sku") ? [] : ["колонку с ценой"]),
  ];
  const choose = (index: number, field: ImportField | null) =>
    // Одно поле — у одной колонки: выбранное в другой колонке снимается там.
    setFields((current) => current.map((f, i) => (i === index ? field : f === field ? null : f)));
  return (
    <Card>
      <div className="flex flex-col gap-xs">
        <StepHeading>Что в какой колонке</StepHeading>
        <p className="text-body text-mute">
          {value.needsMapping
            ? "Мы узнали не всё сами. Для каждой колонки выберите, что в ней, — или «Не загружать»."
            : "Поправьте, если мы ошиблись с колонкой."}{" "}
          Выбор запомним: такой же файл в следующий раз пойдёт сразу на проверку.
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-hairline">
        {value.columns.map((column, i) => (
          <li key={column.index} className="flex flex-wrap items-center gap-md py-md">
            <div className="flex min-w-[200px] flex-1 flex-col">
              <span className="text-body-strong">{column.header}</span>
              <span className="truncate text-small text-mute">
                {column.samples.length > 0 ? column.samples.join(" · ") : "пусто в первых строках"}
              </span>
            </div>
            <label className="flex flex-col gap-xxs">
              <span className="sr-only">Что в колонке «{column.header}»</span>
              <select
                value={fields[i] ?? ""}
                onChange={(e) => choose(i, (e.target.value || null) as ImportField | null)}
                className="h-touch min-w-[200px] rounded-md border border-field-edge bg-canvas px-md text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand"
              >
                <option value="">Не загружать</option>
                {FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {FIELD_LABEL[f]}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
      {missing.length > 0 ? (
        <FormAlert tone="info">Выберите {missing.join(" и ")}.</FormAlert>
      ) : null}
      {save.isError ? (
        <FormAlert>{failureText(save.error, 0) ?? "Не получилось. Повторите"}</FormAlert>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <Button variant="ghost" onClick={onRestart}>
          Другой файл
        </Button>
        <Button disabled={missing.length > 0 || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? <Spinner /> : null}
          {save.isPending ? "Проверяем" : "Проверить"}
        </Button>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ 3. проверка

const LEVEL_ICON = { error: CircleAlert, warning: TriangleAlert, info: Info } as const;

function linesWord(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "строка";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "строки";
  return "строк";
}

function rowsText(rows: number[], count: number): string {
  if (rows.length === 0) return "";
  if (count === 1) return `Строка ${rows[0]}`;
  const shown = rows.slice(0, 8).join(", ");
  return count > 8 ? `Строки ${shown} и ещё ${nf.format(count - 8)}` : `Строки ${shown}`;
}

function CheckStep({
  value,
  onDone,
  onColumns,
  onRestart,
}: {
  value: ImportDto;
  onDone: (next: ImportDto) => void;
  onColumns: () => void;
  onRestart: () => void;
}) {
  const queryClient = useQueryClient();
  const [jumps, setJumps] = useState(false);
  const [same, setSame] = useState(false);
  const errorsFile = useMutation({ mutationFn: () => downloadImportErrors(value.id) });
  const apply = useMutation({
    mutationFn: () => runImport(value.id, { includePriceJumps: jumps, includeSameTitle: same }),
    // Связь оборвалась или загрузку уже пишут — узнать, что на самом деле на сервере.
    onError: async () => {
      const fresh = await queryClient
        .fetchQuery({ ...importQueryOptions(value.id), staleTime: 0 })
        .catch(() => null);
      if (fresh && fresh.status !== "ready") onDone(fresh);
    },
    onSuccess: async (next) => {
      queryClient.setQueryData(importQueryOptions(next.id).queryKey, next);
      onDone(next);
      await invalidateProducts(queryClient);
      await queryClient.invalidateQueries({ queryKey: importsQueryOptions().queryKey });
    },
  });
  const s = value.stats;
  const ready = s.create + s.update - (jumps ? 0 : s.priceJumps) - (same ? 0 : s.sameTitle);
  return (
    <>
      <Card>
        <div className="flex flex-col gap-xxs">
          <StepHeading>Проверили «{value.fileName}»</StepHeading>
          <p className="text-body text-mute">
            Ничего ещё не записано. Посмотрите, что загрузится, и нажмите кнопку внизу.
          </p>
          <div className="-ml-md flex flex-wrap">
            <Button variant="ghost" onClick={onColumns} disabled={apply.isPending}>
              Поменять колонки
            </Button>
            <Button variant="ghost" onClick={onRestart} disabled={apply.isPending}>
              Другой файл
            </Button>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-sm sm:grid-cols-4">
          <Tile label="Новых" value={s.create} />
          <Tile label="Обновятся" value={s.update} />
          <Tile label="Без изменений" value={s.unchanged} />
          <Tile label="С ошибками" value={s.errors} danger={s.errors > 0} />
        </dl>
      </Card>
      {value.issues.length > 0 ? (
        <Card>
          <h2 className="text-heading">Что проверить</h2>
          <ul className="flex flex-col gap-md">
            {value.issues.map((issue) => {
              const Icon = LEVEL_ICON[issue.level as keyof typeof LEVEL_ICON] ?? Info;
              return (
                <li key={issue.code} className="flex gap-md">
                  <Icon
                    className={`mt-xxs size-icon-md shrink-0 ${issue.level === "error" ? "text-danger" : "text-mute"}`}
                    aria-hidden="true"
                  />
                  <div className="flex min-w-0 flex-col gap-xxs">
                    <p className="text-body">
                      {issue.text}
                      {/* Одна строка — её номер ниже; «— 1» без слова читалось как часть текста. */}
                      {issue.count > 1 ? (
                        <span className="text-mute">
                          {" "}
                          — {nf.format(issue.count)} {linesWord(issue.count)}
                        </span>
                      ) : null}
                    </p>
                    {issue.rows.length > 0 ? (
                      <p className="text-small text-mute tabular">
                        {rowsText(issue.rows, issue.count)}
                      </p>
                    ) : null}
                    {issue.code === "price_jump" ? (
                      <Confirm checked={jumps} onChange={setJumps}>
                        Цены верные — загрузить и эти {nf.format(s.priceJumps)}
                      </Confirm>
                    ) : null}
                    {issue.code === "same_title" ? (
                      <Confirm checked={same} onChange={setSame}>
                        Всё равно загрузить как новые ({nf.format(s.sameTitle)})
                      </Confirm>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {s.errors > 0 ? (
            <div className="flex flex-col gap-sm rounded-md bg-canvas p-lg">
              <p className="text-small">
                Строки с ошибками не загрузятся, остальные — да. Скачайте их, исправьте в Excel и
                загрузите этот файл: уже загруженное не задвоится.
              </p>
              <Button
                variant="soft"
                className="w-fit"
                disabled={errorsFile.isPending}
                onClick={() => errorsFile.mutate()}
              >
                Скачать строки с ошибками
              </Button>
              {errorsFile.isError ? (
                <FormAlert>
                  {failureText(errorsFile.error, 0) ?? "Файл не скачался. Повторите"}
                </FormAlert>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}
      {/* Внизу — только главное действие: на телефоне панель не закрывает экран. */}
      <div className="sticky bottom-(--bottom-bar) z-10 -mx-lg flex flex-wrap items-center justify-end gap-md border-t border-hairline bg-canvas px-lg py-md sm:-mx-xxl sm:px-xxl">
        <div className="flex w-full flex-col items-stretch gap-xxs sm:w-auto sm:items-end">
          <Button
            disabled={ready <= 0 || apply.isPending}
            onClick={() => apply.mutate()}
            className="sm:min-w-[220px]"
          >
            {apply.isPending ? <Spinner /> : <Upload aria-hidden="true" />}
            {apply.isPending
              ? "Загружаем…"
              : ready > 0
                ? `Загрузить ${nf.format(ready)} ${productsWord(ready)}`
                : "Загружать нечего"}
          </Button>
          {apply.isPending ? (
            <p className="text-small text-mute">Можно уйти со страницы — загрузка не прервётся</p>
          ) : apply.isError ? (
            <FormAlert>{failureText(apply.error, 0) ?? "Не загрузилось. Повторите"}</FormAlert>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Tile({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: number;
  danger?: boolean;
}) {
  return (
    <div className="flex flex-col gap-xxs rounded-md bg-canvas p-lg">
      <dt className="text-small text-mute">{label}</dt>
      <dd className={`text-title tabular ${danger ? "text-danger-ink" : ""}`}>
        {nf.format(value)}
      </dd>
    </div>
  );
}

function Confirm({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-touch w-fit cursor-pointer items-center gap-md text-body">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-icon-md shrink-0 accent-brand"
      />
      <span>{children}</span>
    </label>
  );
}

// ------------------------------------------------------------------ 4. готово

/** Пока идёт запись или фото по ссылкам — спрашивать ход раз в 2 с. */
const stillRunning = (d: ImportDto | undefined) =>
  d !== undefined && (d.status === "importing" || d.photos.total > d.photos.done + d.photos.failed);

function DoneStep({ value: start }: { value: ImportDto }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Один источник правды — кэш загрузки: ход фото, отмена, повторный вход.
  const query = useQuery({
    ...importQueryOptions(start.id),
    initialData: start,
    refetchInterval: (q) => (stillRunning(q.state.data) ? 2000 : false),
  });
  const value = query.data;
  const photos = value.photos;
  const photosLeft = photos.total - photos.done - photos.failed;
  const undo = useMutation({
    mutationFn: () => cancelImport(value.id),
    onSuccess: async (next) => {
      queryClient.setQueryData(importQueryOptions(next.id).queryKey, next);
      await invalidateProducts(queryClient);
      await queryClient.invalidateQueries({ queryKey: importsQueryOptions().queryKey });
    },
  });
  const errorsFile = useMutation({ mutationFn: () => downloadImportErrors(value.id) });
  // Прервалась (связь, перезапуск сервера) — дописать с того же места.
  const resume = useMutation({
    mutationFn: () => runImport(value.id, { includePriceJumps: false, includeSameTitle: false }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: importQueryOptions(value.id).queryKey }),
    onSuccess: (next) => queryClient.setQueryData(importQueryOptions(next.id).queryKey, next),
  });
  const r = value.result;
  const stale =
    value.status === "importing" &&
    value.startedAt !== null &&
    Date.now() - new Date(value.startedAt).getTime() > 10 * 60_000;
  const broken = value.status === "failed" || stale;
  const canUndo =
    value.undoUntil !== null && !value.undoneAt && new Date(value.undoUntil).getTime() > Date.now();
  if (value.status === "importing" && !stale) {
    return (
      <Card>
        <div className="flex items-center gap-md">
          <Spinner />
          <StepHeading>
            Загружаем товары… Можно уйти со страницы — загрузка не прервётся.
          </StepHeading>
        </div>
      </Card>
    );
  }
  const Icon = value.undoneAt ? RotateCcw : broken ? TriangleAlert : CircleCheck;
  return (
    <Card>
      <div className="flex items-start gap-md">
        <Icon
          className={`size-icon shrink-0 ${value.undoneAt || broken ? "text-mute" : "text-brand"}`}
          aria-hidden="true"
        />
        <div className="flex flex-col gap-xxs">
          <StepHeading>
            {value.undoneAt
              ? "Загрузка отменена"
              : broken
                ? "Загрузка прервалась"
                : "Товары загружены"}
          </StepHeading>
          {broken && !value.undoneAt ? (
            <p className="text-body text-mute tabular">
              {r && r.created + r.updated > 0
                ? `Успели записать: новых — ${nf.format(r.created)}, обновлено — ${nf.format(r.updated)}. `
                : ""}
              Нажмите «Продолжить» — допишем остальное с того же места.
            </p>
          ) : value.undoneAt ? (
            <p className="text-body text-mute">
              Новые товары убраны в архив, у остальных вернулись прежние значения. Что вы поправили
              руками после загрузки — осталось как есть.
            </p>
          ) : r ? (
            <p className="text-body text-mute tabular">
              Новых — {nf.format(r.created)}, обновлено — {nf.format(r.updated)}
              {r.skipped > 0 ? `, не загружено — ${nf.format(r.skipped)}` : ""}.
            </p>
          ) : null}
        </div>
      </div>
      {photos.total > 0 && !value.undoneAt ? (
        <div className="flex flex-col gap-xs">
          <p className="text-body tabular">
            Фото по ссылкам: {nf.format(photos.done)} из {nf.format(photos.total)}
            {photos.failed > 0 ? ` · не загрузилось ${nf.format(photos.failed)}` : ""}
          </p>
          <div
            className="h-sm overflow-hidden rounded-full bg-canvas"
            role="progressbar"
            aria-label="Фото по ссылкам"
            aria-valuemin={0}
            aria-valuemax={photos.total}
            aria-valuenow={photos.done + photos.failed}
          >
            <div
              className="h-full bg-brand"
              style={{
                width: `${Math.round(((photos.done + photos.failed) / photos.total) * 100)}%`,
              }}
            />
          </div>
          {photosLeft > 0 ? (
            <p className="text-small text-mute">
              Фото скачиваются в фоне — товары уже можно смотреть.
            </p>
          ) : null}
        </div>
      ) : null}
      {!value.undoneAt ? (
        <p className="text-small text-mute">
          Фото лежат на компьютере?{" "}
          <Link to="/products/photos" className="text-brand underline-offset-4 hover:underline">
            Добавьте их папкой или архивом
          </Link>
          : имя файла — артикул товара.
        </p>
      ) : null}
      {undo.isError ? (
        <FormAlert>{failureText(undo.error, 0) ?? "Не получилось отменить. Повторите"}</FormAlert>
      ) : null}
      {resume.isError ? (
        <FormAlert>
          {failureText(resume.error, 0) ?? "Не получилось продолжить. Повторите"}
        </FormAlert>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-sm">
        {canUndo ? (
          <Button
            variant="ghost"
            disabled={undo.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "Отменить загрузку? Новые товары уйдут в архив, у остальных вернутся прежние цены и значения.",
                )
              ) {
                undo.mutate();
              }
            }}
          >
            {undo.isPending ? "Отменяем…" : "Отменить загрузку"}
          </Button>
        ) : (
          <span />
        )}
        {broken && !value.undoneAt ? (
          <Button disabled={resume.isPending} onClick={() => resume.mutate()}>
            {resume.isPending ? <Spinner /> : null}
            {resume.isPending ? "Продолжаем…" : "Продолжить загрузку"}
          </Button>
        ) : (
          <Button onClick={() => void navigate({ to: PRODUCTS_PATH })}>Перейти к товарам</Button>
        )}
      </div>
      {canUndo && value.undoUntil ? (
        <p className="text-small text-mute">
          Отменить можно до{" "}
          {new Date(value.undoUntil).toLocaleString("ru-RU", {
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
          })}
          .
        </p>
      ) : null}
      {value.stats.errors > 0 && !value.undoneAt ? (
        <div className="flex flex-wrap items-center gap-sm">
          <p className="text-small text-mute">
            Строки с ошибками не загрузились — {nf.format(value.stats.errors)}.
          </p>
          <Button
            variant="soft"
            disabled={errorsFile.isPending}
            onClick={() => errorsFile.mutate()}
          >
            Скачать строки с ошибками
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

/** «← Товары» над заголовком — как в карточке товара. */
function BackLink() {
  return (
    <Link
      to={PRODUCTS_PATH}
      className="-ml-xs flex min-h-touch w-fit items-center gap-xs text-small text-mute hover:text-ink"
    >
      <ArrowLeft className="size-icon-sm" aria-hidden="true" />
      Товары
    </Link>
  );
}

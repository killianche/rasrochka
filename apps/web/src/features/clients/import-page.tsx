// «Перенос из тетради» (E2.5, D-121): файл → колонки (если не узнали сами или
// человек хочет поправить) → проверка по строкам → «Загрузить N строк» → отчёт.
// Сервер файл не хранит (в нём паспорта): проверка ничего не пишет, загрузка
// присылает тот же файл ещё раз. Повтор файла не задваивает. Перенесённые
// рассрочки не идут в историю и рейтинг — говорим это на проверке и в отчёте.
// Шаги и вид — как у «Загрузить из Excel» товаров (features/products/import-page).
import { webPath } from "@rasrochka/rules";
import { formatDateTime, groupNumber, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useOrgWritable, useRoleCan } from "@/access/can";
import {
  CLIENT_IMPORT_FILE_MAX_BYTES,
  type ClientImportColumns,
  type ClientImportField,
  type ClientImportReport,
  checkClientFile,
  clientImportsQueryOptions,
  downloadClientTemplate,
  fileToBase64,
  runClientFile,
} from "@/api/adapter";
import { Spinner } from "@/components/spinner";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FileInput, FormFooter, Select } from "@/components/ui/field";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  FileSpreadsheet,
  Info,
  Lock,
  TriangleAlert,
  Upload,
} from "@/components/ui/icons";
import { FormAlert, failureText } from "@/features/auth/form-alert";
import { IMPORT_ACCEPT } from "@/features/products/import-accept";
import { errorsCsv, saveText } from "./import-csv";

const T = t.clientImport;
const FILE_MAX_MB = CLIENT_IMPORT_FILE_MAX_BYTES / 1024 / 1024;
const CLIENTS_PATH: string = webPath("clients");
/** Строк с замечаниями на экране — остальные в файле ошибок. */
const ROWS_SHOWN = 20;
const FIELDS = Object.keys(T.field) as ClientImportField[];
const STEP_HEADING = "client-import-step";

interface Picked {
  name: string;
  base64: string;
}

export function ClientImportPage() {
  const canImport = useRoleCan("clients.import");
  const writable = useOrgWritable();
  if (!canImport || !writable) {
    const text = canImport ? T.readOnly : T.ownerOnly;
    return (
      <StateCard
        icon={Lock}
        art="lock"
        title={text.title}
        titleLevel={1}
        action={
          <Link to={CLIENTS_PATH} className={buttonVariants({ variant: "primary" })}>
            {t.sections.clients.title}
          </Link>
        }
      >
        <p>{text.text}</p>
      </StateCard>
    );
  }
  return <ImportFlow />;
}

function ImportFlow() {
  const [file, setFile] = useState<Picked | null>(null);
  const [report, setReport] = useState<ClientImportReport | null>(null);
  const [editColumns, setEditColumns] = useState(false);
  const [done, setDone] = useState<ClientImportReport | null>(null);
  const restart = () => {
    setFile(null);
    setReport(null);
    setDone(null);
    setEditColumns(false);
  };
  const step =
    done !== null
      ? "done"
      : report === null || file === null
        ? "file"
        : report.needsMapping || editColumns
          ? "columns"
          : "check";
  // Новый шаг — фокус на его заголовок (диктор прочтёт).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById(STEP_HEADING)?.focus();
  }, [step]);
  let body: ReactNode;
  if (done !== null) body = <DoneStep value={done} onRestart={restart} />;
  else if (report === null || file === null)
    body = (
      <FileStep
        onChecked={(f, r) => {
          setFile(f);
          setReport(r);
        }}
      />
    );
  else if (step === "columns")
    body = (
      <ColumnsStep
        file={file}
        value={report}
        onChecked={(r) => {
          setReport(r);
          setEditColumns(false);
        }}
        onRestart={restart}
      />
    );
  else
    body = (
      <CheckStep
        file={file}
        value={report}
        onDone={setDone}
        onColumns={() => setEditColumns(true)}
        onRestart={restart}
      />
    );
  return (
    <div className="flex flex-col gap-xl">
      <div className="rise flex flex-col gap-xs">
        <Link
          to={CLIENTS_PATH}
          className="-ml-xs flex w-fit items-center gap-xs text-small text-mute hover:text-ink"
        >
          <ArrowLeft className="size-icon-sm" aria-hidden="true" />
          {t.sections.clients.title}
        </Link>
        <h1 className="text-title">{T.title}</h1>
        <p className="text-body text-mute">{T.lead}</p>
      </div>
      <div className="flex flex-col gap-lg">{body}</div>
    </div>
  );
}

function StepHeading({ children }: { children: ReactNode }) {
  return (
    <h2 id={STEP_HEADING} tabIndex={-1} className="text-heading outline-none">
      {children}
    </h2>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <section className="flex flex-col gap-lg card p-xl">{children}</section>;
}

/** Что важно знать до загрузки: история и рейтинг, вопрос о паспорте. */
function Notes() {
  return (
    <FormAlert tone="info" live={false}>
      {T.check.notInHistory} {T.check.passportAsk}
    </FormAlert>
  );
}

// ------------------------------------------------------------------ 1. файл

function FileStep({
  onChecked,
}: {
  onChecked: (file: Picked, report: ClientImportReport) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [tooBig, setTooBig] = useState(false);
  const check = useMutation({
    mutationFn: async (f: File) => {
      const picked = { name: f.name, base64: await fileToBase64(f) };
      return { picked, report: await checkClientFile(picked.name, picked.base64) };
    },
    onSuccess: ({ picked, report }) => onChecked(picked, report),
  });
  const template = useMutation({ mutationFn: downloadClientTemplate });
  const pick = (files: FileList | File[] | null) => {
    const f = files?.[0];
    if (input.current) input.current.value = "";
    if (!f || check.isPending) return;
    setTooBig(f.size > CLIENT_IMPORT_FILE_MAX_BYTES);
    if (f.size > CLIENT_IMPORT_FILE_MAX_BYTES) return;
    check.mutate(f);
  };
  return (
    <>
      <Card>
        <label
          className="flex min-h-import-drop cursor-pointer flex-col items-center justify-center gap-md rounded-md border border-dashed border-hairline bg-surface p-xl text-center hover:bg-surface-pressed has-focus-visible:ring-2 has-focus-visible:ring-brand"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick([...e.dataTransfer.files]);
          }}
        >
          {check.isPending ? (
            <Spinner />
          ) : (
            <FileSpreadsheet className="size-icon text-mute" aria-hidden="true" />
          )}
          <span id={STEP_HEADING} tabIndex={-1} className="text-heading outline-none">
            {check.isPending ? T.file.checking : T.file.pick}
          </span>
          <span className="text-body text-mute">{T.file.hint(FILE_MAX_MB)}</span>
          <FileInput
            ref={input}
            accept={IMPORT_ACCEPT}
            className="sr-only"
            disabled={check.isPending}
            onChange={(e) => pick(e.target.files)}
          />
        </label>
        {tooBig ? (
          <FormAlert>{T.api.tooLarge(FILE_MAX_MB)}</FormAlert>
        ) : check.isError ? (
          <FormAlert>{failureText(check.error, 0) ?? t.common.failedRetry}</FormAlert>
        ) : null}
        <div className="flex flex-wrap gap-sm">
          <Button variant="soft" disabled={template.isPending} onClick={() => template.mutate()}>
            {T.file.template}
          </Button>
        </div>
        {template.isError ? (
          <FormAlert>{failureText(template.error, 0) ?? t.common.failedRetry}</FormAlert>
        ) : null}
        <Notes />
      </Card>
      <Recent />
    </>
  );
}

function Recent() {
  const query = useQuery(clientImportsQueryOptions());
  const items = query.data ?? [];
  if (items.length === 0) return null;
  return (
    <Card>
      <h2 className="text-heading">{T.recent.title}</h2>
      <ul className="flex flex-col divide-y divide-hairline">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-sm py-md">
            <span className="min-w-0 truncate text-body">{i.fileName}</span>
            <span className="text-small text-mute tabular">
              {formatDateTime(i.createdAt)} ·{" "}
              {i.status === "importing"
                ? T.recent.running
                : i.status === "failed"
                  ? T.recent.failed
                  : i.result
                    ? T.recent.summary(
                        i.result.clientsCreated + i.result.clientsLinked,
                        i.result.contractsCreated,
                      )
                    : ""}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------------ 2. колонки

const columnsOf = (r: ClientImportReport): ClientImportColumns =>
  r.columns.map((c) => ({ index: c.index, field: c.field }));

function ColumnsStep({
  file,
  value,
  onChecked,
  onRestart,
}: {
  file: Picked;
  value: ClientImportReport;
  onChecked: (next: ClientImportReport) => void;
  onRestart: () => void;
}) {
  const [fields, setFields] = useState<Array<ClientImportField | null>>(
    value.columns.map((c) => c.field),
  );
  const check = useMutation({
    mutationFn: () =>
      checkClientFile(
        file.name,
        file.base64,
        value.columns.map((c, i) => ({ index: c.index, field: fields[i] ?? null })),
      ),
    onSuccess: onChecked,
  });
  const has = (f: ClientImportField) => fields.includes(f);
  const ready = has("phone") && (has("fullName") || (has("lastName") && has("firstName")));
  const choose = (index: number, field: ClientImportField | null) =>
    // Одно поле — у одной колонки: выбранное в другой колонке снимается там.
    setFields((cur) => cur.map((f, i) => (i === index ? field : f === field ? null : f)));
  return (
    <Card>
      <div className="flex flex-col gap-xs">
        <StepHeading>{T.columns.title}</StepHeading>
        <p className="text-body text-mute">{T.columns.text}</p>
      </div>
      <ul className="flex flex-col divide-y divide-hairline">
        {value.columns.map((column, i) => (
          <li key={column.index} className="flex flex-wrap items-center gap-md py-md">
            <div className="flex min-w-import-column flex-1 flex-col">
              <span className="text-body-strong">{column.header || "—"}</span>
              <span className="truncate text-small text-mute">{column.samples.join(" · ")}</span>
            </div>
            <label className="flex flex-col gap-xxs">
              <span className="sr-only">{column.header}</span>
              <Select
                className="min-w-import-column"
                value={fields[i] ?? ""}
                onChange={(e) => choose(i, (e.target.value || null) as ClientImportField | null)}
              >
                <option value="">{T.skip}</option>
                {FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {T.field[f]}
                  </option>
                ))}
              </Select>
            </label>
          </li>
        ))}
      </ul>
      {!ready ? <FormAlert tone="info">{T.columns.needed}</FormAlert> : null}
      {check.isError ? (
        <FormAlert>{failureText(check.error, 0) ?? t.common.failedRetry}</FormAlert>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <Button variant="ghost" onClick={onRestart}>
          {T.check.another}
        </Button>
        <Button disabled={!ready || check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? <Spinner /> : null}
          {T.columns.recheck}
        </Button>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ 3. проверка

function downloadErrors(value: ClientImportReport) {
  saveText(
    T.check.errorsFileName,
    errorsCsv(
      value.columns.map((c) => c.header),
      value.rows,
      T.check.errorsColumn,
    ),
  );
}

function Rows({ value }: { value: ClientImportReport }) {
  const rows = value.rows.filter((r) => r.issues.length > 0);
  if (rows.length === 0) return null;
  const errors = rows.filter((r) => r.status === "error").length;
  return (
    <Card>
      <h2 className="text-heading">{T.check.rowsTitle}</h2>
      <ul className="flex flex-col gap-md">
        {rows.slice(0, ROWS_SHOWN).map((r) => (
          <li key={r.row} className="flex flex-col gap-xxs">
            <p className="text-body-strong tabular">{T.check.row(r.row)}</p>
            {r.issues.map((issue) => {
              const Icon =
                issue.level === "error"
                  ? CircleAlert
                  : r.status === "existing"
                    ? Info
                    : TriangleAlert;
              return (
                <p key={`${issue.code}-${issue.text}`} className="flex gap-sm text-body">
                  <Icon
                    className={`mt-xxs size-icon-md shrink-0 ${issue.level === "error" ? "text-danger" : "text-mute"}`}
                    aria-hidden="true"
                  />
                  <span>{issue.text}</span>
                </p>
              );
            })}
          </li>
        ))}
      </ul>
      {rows.length > ROWS_SHOWN ? (
        <p className="text-small text-mute">{T.check.moreRows(rows.length - ROWS_SHOWN)}</p>
      ) : null}
      {errors > 0 ? (
        <Button variant="soft" className="w-fit" onClick={() => downloadErrors(value)}>
          {T.check.errorsFile}
        </Button>
      ) : null}
    </Card>
  );
}

function CheckStep({
  file,
  value,
  onDone,
  onColumns,
  onRestart,
}: {
  file: Picked;
  value: ClientImportReport;
  onDone: (r: ClientImportReport) => void;
  onColumns: () => void;
  onRestart: () => void;
}) {
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: () => runClientFile(file.name, file.base64, columnsOf(value)),
    onSuccess: async (r) => {
      onDone(r);
      // Клиенты, рассрочки и список загрузок — заново.
      await queryClient.invalidateQueries();
    },
  });
  const s = value.stats;
  return (
    <>
      <Card>
        <div className="flex flex-col gap-xxs">
          <StepHeading>
            {T.check.title} · {value.fileName}
          </StepHeading>
          <div className="-ml-md flex flex-wrap">
            <Button variant="ghost" onClick={onColumns} disabled={run.isPending}>
              {T.columns.title}
            </Button>
            <Button variant="ghost" onClick={onRestart} disabled={run.isPending}>
              {T.check.another}
            </Button>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-sm sm:grid-cols-4">
          <Tile label={T.check.ready} value={s.ready} />
          <Tile label={T.check.contracts} value={s.contracts} />
          <Tile label={T.check.existing} value={s.existing} />
          <Tile label={T.check.errors} value={s.errors} danger={s.errors > 0} />
        </dl>
        {s.ready === 0 ? (
          <p className="text-body text-mute">
            {s.existing > 0 && s.errors === 0 ? T.check.allExisting : T.check.nothing}
          </p>
        ) : null}
        <Notes />
      </Card>
      <Rows value={value} />
      <FormFooter always className="flex-row flex-wrap items-center justify-end gap-md">
        <div className="flex w-full flex-col items-stretch gap-xxs sm:w-auto sm:items-end">
          <Button
            disabled={s.ready <= 0 || run.isPending}
            onClick={() => run.mutate()}
            className="sm:min-w-import-submit"
          >
            {run.isPending ? <Spinner /> : <Upload aria-hidden="true" />}
            {run.isPending ? T.check.running : T.check.run(s.ready)}
          </Button>
          {run.isError ? (
            <FormAlert>{failureText(run.error, 0) ?? t.common.failedRetry}</FormAlert>
          ) : null}
        </div>
      </FormFooter>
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
    <div className="flex flex-col gap-xxs rounded-md bg-surface-2 p-lg">
      <dt className="text-small text-mute">{label}</dt>
      <dd className={`text-title tabular ${danger ? "text-danger-ink" : ""}`}>
        {groupNumber(value)}
      </dd>
    </div>
  );
}

// ------------------------------------------------------------------ 4. готово

function DoneStep({ value, onRestart }: { value: ClientImportReport; onRestart: () => void }) {
  const r = value.result;
  if (r === null) return null;
  return (
    <>
      <Card>
        <div className="flex items-start gap-md">
          <CircleCheck className="size-icon shrink-0 text-brand" aria-hidden="true" />
          <StepHeading>{T.done.title}</StepHeading>
        </div>
        <dl className="flex flex-col divide-y divide-hairline tabular">
          <Line label={T.done.added}>
            {T.done.clients(r.clientsCreated)}, {T.done.installments(r.contractsCreated)}
          </Line>
          {r.clientsLinked > 0 ? (
            <Line label={T.done.linked}>{T.done.clients(r.clientsLinked)}</Line>
          ) : null}
          <Line label={T.done.already}>
            {T.done.clients(r.clientsExisting)}, {T.done.installments(r.contractsExisting)}
          </Line>
          <Line label={T.done.errors} danger={r.errors > 0}>
            {groupNumber(r.errors)}
          </Line>
        </dl>
        <Notes />
        <div className="flex flex-wrap gap-sm">
          <Link to={CLIENTS_PATH} className={buttonVariants({ variant: "primary" })}>
            {T.done.toClients}
          </Link>
          <Link to={webPath("contracts") as string} className={buttonVariants({ variant: "soft" })}>
            {T.done.toContracts}
          </Link>
          <Button variant="ghost" onClick={onRestart}>
            {T.check.another}
          </Button>
        </div>
      </Card>
      <Rows value={value} />
    </>
  );
}

function Line({
  label,
  danger = false,
  children,
}: {
  label: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-sm py-md">
      <dt className="text-body text-mute">{label}</dt>
      <dd className={`text-body-strong ${danger ? "text-danger-ink" : ""}`}>{children}</dd>
    </div>
  );
}

// Что на самом деле есть в вебе (apps/web, TanStack Router): какие файлы
// рисуют окно и куда из него ведут ссылки. Маршруты веба — кодом в
// apps/web/src/router.tsx: у каждого createRoute адрес — webPath("ключ"),
// страница — импорт (обычный или lazyPage(() => import(…))). Разделы меню
// строятся одним createRoute по SECTIONS, их страницы — объект SECTION_PAGES
// с ключами окон. Это сверяется с links реестра (site-map.test.ts).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { closure, type ExpoApp, hrefTargets, resolveImport } from "./expo";

/**
 * Общие состояния окна, как боковое меню: «Нет доступа» (с кнопкой
 * «Зарегистрировать магазин») может показать любое окно кабинета — в links
 * окон не повторяется. Пути — от apps/web.
 */
export const WEB_SHARED_STATES = ["src/features/sections/no-access.tsx"];

/**
 * Переходы, которые код строит не ссылкой webPath, а по правам человека:
 * «/» ведёт в первый доступный раздел (homePath: «Сегодня» сотруднику, обзор
 * админке), без магазина — «Нет доступа» с регистрацией.
 */
export const WEB_COMPUTED_LINKS: Readonly<Record<string, readonly string[]>> = {
  home: ["today", "admin-overview", "register"],
};

/** Функции ссылок веба: адрес окна по ключу. */
export const WEB_HREF_FNS = "webPath|webDevPath|webDevHref";

export interface WebRoute {
  /** Файлы, которые рисуют окно (вместе со всем, что они импортируют). */
  files: Set<string>;
  /** Переходы прямо в описании маршрута: redirect({ to: webPath("login") }). */
  targets: Set<string>;
}

/** Строковый аргумент вызова f("x") — «x». */
function stringArg(call: ts.CallExpression): string | null {
  const arg = call.arguments[0];
  return arg && ts.isStringLiteral(arg) ? arg.text : null;
}

function calleeName(call: ts.CallExpression): string | null {
  return ts.isIdentifier(call.expression) ? call.expression.text : null;
}

const hrefFn = new RegExp(`^(?:${WEB_HREF_FNS})$`);

/**
 * Окна веба по router.tsx: ключ окна → файлы страницы и переходы маршрута.
 * sectionKeys — окна-разделы (их маршруты — один createRoute по SECTIONS).
 */
export function webRoutes(
  app: ExpoApp,
  routerFile: string,
  sectionKeys: readonly string[],
): Map<string, WebRoute> {
  const source = readFileSync(routerFile, "utf8");
  const file = ts.createSourceFile(
    routerFile,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const imported = new Map<string, string>();
  const objects = new Map<string, ts.ObjectLiteralExpression>();
  const routes: { keys: readonly string[]; props: ts.ObjectLiteralElementLike[] }[] = [];

  const dynamicImport = (node: ts.Node): string | null => {
    let spec: string | null = null;
    const find = (n: ts.Node): void => {
      if (spec !== null) return;
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
        spec = stringArg(n);
        return;
      }
      ts.forEachChild(n, find);
    };
    find(node);
    return spec;
  };

  const index = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) {
      const spec = (node.moduleSpecifier as ts.StringLiteral).text;
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) {
        for (const el of bindings.elements) if (!el.isTypeOnly) imported.set(el.name.text, spec);
      }
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      // const Page = lazyPage(() => import("@/features/x"), "Page")
      if (ts.isCallExpression(node.initializer)) {
        const spec = dynamicImport(node.initializer);
        if (spec !== null) imported.set(node.name.text, spec);
      }
      if (ts.isObjectLiteralExpression(node.initializer))
        objects.set(node.name.text, node.initializer);
    } else if (ts.isCallExpression(node) && calleeName(node) === "createRoute") {
      const arg = node.arguments[0];
      if (arg && ts.isObjectLiteralExpression(arg)) {
        const path = arg.properties.find(
          (p): p is ts.PropertyAssignment =>
            ts.isPropertyAssignment(p) && p.name.getText(file) === "path",
        );
        if (path) {
          const init = path.initializer;
          const key =
            ts.isCallExpression(init) && hrefFn.test(calleeName(init) ?? "")
              ? stringArg(init)
              : null;
          routes.push({
            keys: key !== null ? [key] : sectionKeys,
            props: arg.properties.filter(
              (p) => p !== path && !(p.name && p.name.getText(file) === "getParentRoute"),
            ),
          });
        }
      }
    }
    ts.forEachChild(node, index);
  };
  index(file);

  const result = new Map<string, WebRoute>();
  for (const route of routes) {
    for (const key of route.keys) {
      const entries = new Set<string>();
      const targets = new Set<string>();
      const own = (name: string): ts.PropertyAssignment | undefined =>
        objects
          .get(name)
          ?.properties.find(
            (p): p is ts.PropertyAssignment =>
              ts.isPropertyAssignment(p) && p.name.getText(file).replace(/"/g, "") === key,
          );
      const walk = (node: ts.Node): void => {
        // SECTION_PAGES[section.id] ?? (() => <SectionPage …/>): своя страница
        // раздела есть — запасная не рисуется.
        if (
          ts.isBinaryExpression(node) &&
          node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
          ts.isElementAccessExpression(node.left) &&
          ts.isIdentifier(node.left.expression) &&
          own(node.left.expression.text)
        ) {
          walk(node.left);
          return;
        }
        if (ts.isIdentifier(node)) {
          const spec = imported.get(node.text);
          const target = spec ? resolveImport(app, routerFile, spec) : null;
          if (target) entries.add(target);
          // SECTION_PAGES[section.id] — страница этого раздела.
          const page = own(node.text);
          if (page) walk(page.initializer);
        } else if (ts.isCallExpression(node)) {
          const name = calleeName(node);
          const arg = stringArg(node);
          if (name !== null && hrefFn.test(name) && arg !== null) targets.add(arg);
          if (node.expression.kind === ts.SyntaxKind.ImportKeyword && arg !== null) {
            const target = resolveImport(app, routerFile, arg);
            if (target) entries.add(target);
          }
        }
        ts.forEachChild(node, walk);
      };
      for (const prop of route.props) walk(prop);
      const shared = new Set(WEB_SHARED_STATES.map((f) => join(app.root, f)));
      const files = closure(app, [...entries], shared);
      for (const k of hrefTargets({ ...app, hrefFn: WEB_HREF_FNS }, files)) targets.add(k);
      result.set(key, { files, targets });
    }
  }
  return result;
}

// Карта окон для людей: docs/site-map.md (дерево, меню, граф mermaid) и
// страница /karta/ для владельца (телефон, светлая, без широких таблиц).
// Цвета, отступы и шрифт — токены темы «Небо» (packages/tokens).

import { t } from "@rasrochka/texts";
import { colors, radius, space, webFontStack } from "@rasrochka/tokens";
import { APPS, type AppMap, type BlockNode, buildMap, type Node } from "./model";

const M = t.screens.map;

const maps = (): AppMap[] => APPS.map(buildMap);

const titleOf = (map: AppMap, key: string) => map.byKey.get(key)?.title ?? key;

// ——— Markdown ———

/** «Первые шаги → Плитки дня (Пришло сегодня, Просрочено, Ждём) → …» */
const mdBlocks = (blocks: BlockNode[]): string =>
  blocks
    .map((b) =>
      b.inner.length ? `${b.title} (${b.inner.map((i) => i.title).join(", ")})` : b.title,
    )
    .join(" → ");

function mdNode(map: AppMap, node: Node, depth: number): string[] {
  const pad = "  ".repeat(depth);
  const marks = node.marks.length ? ` _(${node.marks.join(", ")})_` : "";
  const links = node.links.length ? node.links.map((k) => titleOf(map, k)).join(", ") : M.noLinks;
  return [
    `${pad}- **${node.title}** \`${node.path}\`${marks} — ${M.links.toLowerCase()}: ${links}`,
    ...(node.blocks.length ? [`${pad}  - ${M.blocks}: ${mdBlocks(node.blocks)}`] : []),
    ...node.children.flatMap((child) => mdNode(map, child, depth + 1)),
  ];
}

// Префикс — чтобы ключ не совпал со словом mermaid (end, graph, style).
const mermaidId = (key: string) => `n_${key.replace(/-/g, "_")}`;

function mdApp(map: AppMap): string[] {
  const lines = [`## ${map.title}`, ""];
  for (const menu of map.menus) {
    lines.push(`**${menu.title}:**`, "");
    menu.items.forEach((item, i) => {
      // Группа меню (D-132) — подписью перед первым пунктом группы.
      if (item.group && item.group !== menu.items[i - 1]?.group) {
        lines.push(...(i > 0 ? [""] : []), `*${item.group}:*`, "");
      }
      const inside = item.inside ? ` (${item.inside})` : "";
      lines.push(`${i + 1}. ${item.title}${inside} — ${M.rights.toLowerCase()}: ${item.rights}`);
    });
    lines.push("");
  }
  lines.push(`### ${M.windows}`, "");
  for (const root of map.roots) lines.push(...mdNode(map, root, 0));
  lines.push("", `### ${M.graph}`, "");
  if (map.app === "web") lines.push(`> ${M.webLinksNote}`, "");
  lines.push("```mermaid", "flowchart LR");
  for (const node of map.byKey.values()) {
    lines.push(`  ${mermaidId(node.key)}["${node.title.replace(/"/g, "'")}"]`);
  }
  for (const [from, to] of map.edges) lines.push(`  ${mermaidId(from)} --> ${mermaidId(to)}`);
  lines.push("```", "");
  return lines;
}

export function renderMarkdown(): string {
  return [`# ${M.title}`, "", `> ${M.generated}`, "", M.lead, "", ...maps().flatMap(mdApp)].join(
    "\n",
  );
}

// ——— HTML ———

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const anchor = (map: AppMap, key: string) => `${map.app}-${key}`;

function chip(map: AppMap, key: string): string {
  return `<a class="chip" href="#${anchor(map, key)}">${esc(titleOf(map, key))}</a>`;
}

function htmlBlocks(blocks: BlockNode[]): string {
  return `<ol class="blocks">${blocks
    .map((b) => `<li>${esc(b.title)}${b.inner.length ? htmlBlocks(b.inner) : ""}</li>`)
    .join("")}</ol>`;
}

function htmlNode(map: AppMap, node: Node): string {
  const marks = node.marks.map((m) => `<span class="mark">${esc(m)}</span>`).join("");
  const links = node.links.length
    ? node.links.map((k) => chip(map, k)).join("")
    : `<span class="none">${esc(M.noLinks)}</span>`;
  const incoming = node.incoming.length
    ? `<p class="row"><span class="label">${esc(M.from)}:</span>${node.incoming.map((k) => chip(map, k)).join("")}</p>`
    : "";
  const children = node.children.length
    ? `<div class="children">${node.children.map((c) => htmlNode(map, c)).join("")}</div>`
    : "";
  return `<section class="card" id="${anchor(map, node.key)}">
<h4>${esc(node.title)} ${marks}</h4>
<p class="path">${esc(node.path)}</p>
<p class="row"><span class="label">${esc(M.links)}:</span>${links}</p>
${incoming}
${node.blocks.length ? `<p class="label">${esc(M.blocks)}:</p>${htmlBlocks(node.blocks)}` : ""}
</section>${children}`;
}

function htmlApp(map: AppMap): string {
  const menus = map.menus
    .map(
      (menu) => `<h3>${esc(menu.title)}</h3>
<ol class="menu">${menu.items
        .map(
          (item, i, items) =>
            `<li>${
              item.group && item.group !== items[i - 1]?.group
                ? `<span class="label">${esc(item.group)}</span><br>`
                : ""
            }<a href="#${anchor(map, item.key)}">${esc(item.title)}</a>${
              item.inside ? ` <span class="none">${esc(item.inside)}</span>` : ""
            }<br><span class="who">${esc(M.rights)}: ${esc(item.rights)}</span></li>`,
        )
        .join("")}</ol>`,
    )
    .join("\n");
  const note = map.app === "web" ? `<p class="note">${esc(M.webLinksNote)}</p>` : "";
  return `<h2 id="${map.app}">${esc(map.title)}</h2>
${menus}
<h3>${esc(M.windows)}</h3>
${note}
${map.roots.map((r) => htmlNode(map, r)).join("\n")}`;
}

export function renderHtml(): string {
  const c = colors.light;
  const all = maps();
  const nav = all.map((m) => `<a class="chip" href="#${m.app}">${esc(m.title)}</a>`).join("");
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(M.title)}</title>
<style>
body{margin:0;background:${c.canvas};color:${c.ink};font:16px/1.45 ${webFontStack}}
main{max-width:720px;margin:0 auto;padding:${space.lg}px}
h1{font-size:28px;margin:${space.lg}px 0 ${space.xs}px}
h2{font-size:22px;margin:${space.xxl}px 0 ${space.sm}px;color:${c.brand}}
h3{font-size:17px;margin:${space.xl}px 0 ${space.sm}px}
h4{font-size:16px;margin:0}
p{margin:${space.xxs}px 0}
.lead,.note,.none,.who{color:${c.mute}}
.note,.who{font-size:14px}
.nav{position:sticky;top:0;background:${c.canvas};padding:${space.sm}px 0;display:flex;flex-wrap:wrap;gap:${space.xs}px}
.menu{background:${c.surface};border-radius:${radius.lg}px;padding:${space.md}px ${space.md}px ${space.md}px ${space.xxl}px;margin:0}
.menu li{padding:${space.xxs}px 0}
.blocks{margin:${space.xxs}px 0;padding-left:${space.xl}px}
.blocks .blocks{color:${c.mute};font-size:14px}
a{color:${c.brand}}
.card{background:${c.surface};border:1px solid ${c.hairline};border-radius:${radius.md}px;padding:${space.md}px;margin:${space.sm}px 0}
.card:target{border-color:${c.brand}}
.children{margin-left:${space.lg}px;padding-left:${space.sm}px;border-left:2px solid ${c.brandSoft}}
.path{font:13px ui-monospace,monospace;color:${c.mute};word-break:break-all}
.row{display:flex;flex-wrap:wrap;gap:${space.xs}px;align-items:center}
.label{color:${c.mute};font-size:14px}
.chip{display:inline-block;background:${c.brandSoft};color:${c.brandSoftInk};border-radius:${radius.full}px;padding:${space.xxs / 2}px ${space.sm}px;font-size:14px;text-decoration:none}
.mark{display:inline-block;background:${c.surface2};color:${c.mute};border-radius:${radius.full}px;padding:0 ${space.xs}px;font-size:12px;font-weight:400;vertical-align:middle}
footer{color:${c.mute};font-size:13px;margin:${space.xxl}px 0}
</style>
</head>
<body>
<main>
<h1>${esc(M.title)}</h1>
<p class="lead">${esc(M.lead)}</p>
<nav class="nav">${nav}</nav>
${all.map(htmlApp).join("\n")}
<footer>${esc(M.generated)}</footer>
</main>
</body>
</html>
`;
}

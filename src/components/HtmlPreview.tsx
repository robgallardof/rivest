import { useMemo } from "react";
import { useTranslation } from "react-i18next";

const allowed = new Set("article aside b blockquote br caption code dd del details div dl dt em footer h1 h2 h3 h4 h5 h6 header hr i kbd li main mark nav ol p pre s section small span strong sub summary sup table tbody td th thead tr u ul".split(" "));
const drop = new Set(["script", "style", "template", "svg", "math", "iframe", "object", "noscript", "head"]);

export function renderStaticHtml(html: string, doc = document): string {
  const template = doc.createElement("template");
  template.innerHTML = html;
  const output = doc.createElement("div");
  const stack: Array<{ node: Node; parent: HTMLElement }> = Array.from(template.content.childNodes).reverse().map((node) => ({ node, parent: output }));
  while (stack.length) {
    const { node, parent } = stack.pop()!;
    if (node.nodeType === 3) { parent.append(doc.createTextNode(node.textContent ?? "")); continue; }
    if (node.nodeType !== 1) continue;
    const tag = (node as Element).localName;
    if (drop.has(tag)) continue;
    const child = allowed.has(tag) ? doc.createElement(tag) : parent;
    if (child !== parent) parent.append(child);
    for (const entry of Array.from(node.childNodes).reverse()) stack.push({ node: entry, parent: child });
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>:root{color-scheme:light dark}body{font: 15px system-ui;line-height:1.6;margin:1.25rem;overflow-wrap:anywhere}pre{white-space:pre-wrap}table{border-collapse:collapse}td,th{padding:.3rem .5rem;border:1px solid GrayText}</style></head><body>${output.innerHTML}</body></html>`;
}

export default function HtmlPreview({ value }: { value: string }) {
  const { t } = useTranslation();
  const source = useMemo(() => renderStaticHtml(value), [value]);
  return <iframe className="html-preview" title={t("htmlPreview")} sandbox="" srcDoc={source} />;
}

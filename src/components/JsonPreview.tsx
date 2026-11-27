import { useState } from "react";
import { ChevronDown, ChevronRight, Copy, Link2, Variable } from "lucide-react";
import { useTranslation } from "react-i18next";

import { jsonType, stringifyJson, type JsonValue } from "../lib/json-data";

type NodeProps = {
  value: JsonValue;
  name?: string;
  path: string;
  onCopy: (text: string) => void;
  onMap: (value: string, path: string, key?: string) => void;
};

const pageSize = 50;

function JsonNode({ value, name, path, onCopy, onMap }: NodeProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(name === undefined);
  const [visible, setVisible] = useState(pageSize);
  const type = jsonType(value);
  const entries = type === "object" || type === "array" ? Object.entries(value!) as [string, JsonValue][] : null;
  const array = Array.isArray(value);
  let summary = array ? "[]" : "{}";
  if (entries?.length) summary = array ? `[${entries.length}]` : `{${entries.length}}`;
  if (!entries) {
    summary = typeof value === "string" && value.length > 240
      ? `${JSON.stringify(value.slice(0, 240))}…`
      : stringifyJson(value);
  }

  return (
    <li>
      <div className="json-preview-row">
        {entries && entries.length > 0 && (
          <button type="button" className="icon-button json-expand" aria-expanded={expanded}
            aria-label={t("jsonExpand", { path })} onClick={() => setExpanded(!expanded)}>
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        )}
        <code className="json-preview-label">
          <span className="json-preview-key">{name === undefined ? "$" : name}</span>
          <span className="json-type">{type === "integer" ? "int" : type}</span>
          <span className={entries ? "muted" : `json-preview-${type}`}>{summary}</span>
        </code>
        <div className="json-preview-actions">
          <button type="button" className="icon-button" title={t("jsonCopyValue", { path })}
            aria-label={t("jsonCopyValue", { path })}
            onClick={() => onCopy(typeof value === "string" ? value : stringifyJson(value, 2))}>
            <Copy size={14} />
          </button>
          <button type="button" className="icon-button" title={t("jsonCopyPath", { path })}
            aria-label={t("jsonCopyPath", { path })} onClick={() => onCopy(path)}>
            <Link2 size={14} />
          </button>
          <button type="button" className="icon-button" title={t("mapValue", { path })}
            aria-label={t("mapValue", { path })}
            onClick={() => onMap(typeof value === "string" ? value : stringifyJson(value), path, name)}>
            <Variable size={14} />
          </button>
        </div>
      </div>
      {expanded && entries && entries.length > 0 && (
        <ul>
          {entries.slice(0, visible).map(([key, child]) => (
            <JsonNode key={key} name={key} value={child}
              path={`${path}[${array ? key : JSON.stringify(key)}]`} onCopy={onCopy} onMap={onMap} />
          ))}
          {visible < entries.length && (
            <li><button type="button" className="text-button" onClick={() => setVisible(visible + pageSize)}>
              {t("jsonShowMore", { count: Math.min(pageSize, entries.length - visible) })}
            </button></li>
          )}
        </ul>
      )}
    </li>
  );
}

export default function JsonPreview({ value, onCopy, onMap }: Pick<NodeProps, "value" | "onCopy" | "onMap">) {
  const { t } = useTranslation();
  return (
    <section className="json-preview" aria-label={t("jsonPreview")}>
      <ul><JsonNode value={value} onCopy={onCopy} onMap={onMap} path="$" /></ul>
    </section>
  );
}

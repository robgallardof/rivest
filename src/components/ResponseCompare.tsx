import { useState } from "react";
import { GitCompareArrows, Pin, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ApiResponse } from "../lib/models";
import { diffJson } from "../lib/response-diff";
export default function ResponseCompare({
  response,
  baseline,
  setBaseline,
}: {
  response: ApiResponse;
  baseline: ApiResponse | null;
  setBaseline: (value: ApiResponse | null) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false),
    [ignore, setIgnore] = useState("");
  let differences;
  try {
    differences = baseline
      ? diffJson(
          JSON.parse(baseline.body),
          JSON.parse(response.body),
          ignore.split(",").map((s) => s.trim()),
        )
      : [];
  } catch {
    differences =
      baseline?.body === response.body
        ? []
        : [{ path: "$", before: baseline?.body, after: response.body }];
  }
  const describe = (v: unknown) => (v === undefined ? "∅" : JSON.stringify(v));
  return (
    <div className="response-compare">
      <div className="compare-actions">
        <button
          className="text-button"
          onClick={() => setBaseline(structuredClone(response))}
        >
          <Pin size={12} />
          {t(baseline ? "replaceBaseline" : "pinBaseline")}
        </button>
        {baseline && (
          <>
            <button className="text-button" onClick={() => setOpen((v) => !v)}>
              <GitCompareArrows size={13} />
              {differences.length} {t("changes")} ·{" "}
              {response.durationMs - baseline.durationMs > 0 ? "+" : ""}
              {response.durationMs - baseline.durationMs} ms
            </button>
            <button
              className="icon-button"
              aria-label={t("close")}
              onClick={() => {
                setBaseline(null);
                setOpen(false);
              }}
            >
              <X size={12} />
            </button>
          </>
        )}
      </div>
      {open && baseline && (
        <div className="compare-results">
          <label>
            {t("ignorePaths")}
            <input
              value={ignore}
              placeholder="meta.timestamp, requestId"
              onChange={(e) => setIgnore(e.target.value)}
            />
          </label>
          <div className="compare-status">
            HTTP {baseline.status} → {response.status}
          </div>
          {differences.length === 0 ? (
            <p className="muted small">{t("noChanges")}</p>
          ) : (
            differences.slice(0, 200).map((d) => (
              <div className="diff-row" key={d.path}>
                <code>{d.path}</code>
                <code className="diff-before">{describe(d.before)}</code>
                <code className="diff-after">{describe(d.after)}</code>
              </div>
            ))
          )}
          {differences.length > 200 && (
            <p className="muted small">{t("diffLimit")}</p>
          )}
        </div>
      )}
    </div>
  );
}

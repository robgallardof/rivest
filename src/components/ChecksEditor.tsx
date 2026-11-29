import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { checkKinds, newCheck, type CheckKind, type ResponseCheck } from "../lib/checks";

export default function ChecksEditor({
  checks,
  onChange,
}: {
  checks: ResponseCheck[];
  onChange: (next: ResponseCheck[]) => void;
}) {
  const { t } = useTranslation();

  function updateCheck(id: string, patch: Partial<ResponseCheck>) {
    onChange(checks.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  return (
    <div className="checks-editor">
      <p className="muted small checks-hint">{t("checksHint")}</p>
      {checks.map((check) => {
        const needsTarget = check.kind === "header-contains" || check.kind.startsWith("json-path");
        const needsExpected = check.kind !== "status-2xx" && check.kind !== "json-path-exists";
        return (
          <div className="check-row" key={check.id}>
            <input
              type="checkbox"
              checked={check.enabled}
              aria-label={t("checkEnabled")}
              onChange={(event) => updateCheck(check.id, { enabled: event.target.checked })}
            />
            <select
              aria-label={t("checkType")}
              value={check.kind}
              onChange={(event) => {
                const kind = event.target.value as CheckKind;
                const defaults = newCheck(kind);
                updateCheck(check.id, {
                  kind,
                  target: defaults.target,
                  expected: defaults.expected,
                });
              }}
            >
              {checkKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`checkKind_${kind}`)}
                </option>
              ))}
            </select>
            {needsTarget ? (
              <input
                aria-label={t("checkTarget")}
                placeholder={check.kind === "header-contains" ? "content-type" : "$.id"}
                value={check.target}
                onChange={(event) => updateCheck(check.id, { target: event.target.value })}
              />
            ) : (
              <span className="check-placeholder" aria-hidden="true">—</span>
            )}
            {needsExpected ? (
              <input
                aria-label={t("checkExpected")}
                placeholder={check.kind === "duration-under" ? "500" : check.kind === "status-equals" ? "200" : t("value")}
                value={check.expected}
                onChange={(event) => updateCheck(check.id, { expected: event.target.value })}
              />
            ) : (
              <span className="check-placeholder" aria-hidden="true">—</span>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={t("delete")}
              onClick={() => onChange(checks.filter((item) => item.id !== check.id))}
            >
              <Trash2 size={14} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="text-button add-row"
        onClick={() => onChange([...checks, newCheck("status-2xx")])}
      >
        <Plus size={14} />
        {t("addCheck")}
      </button>
    </div>
  );
}

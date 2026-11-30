import { Plus, Trash2, LockKeyhole } from "lucide-react";
import { useTranslation } from "react-i18next";
import { type Pair, pair } from "../lib/models";
export default function PairEditor({
  rows,
  onChange,
  secretControl = false,
}: {
  rows: Pair[];
  onChange: (rows: Pair[]) => void;
  secretControl?: boolean;
}) {
  const { t } = useTranslation();
  const update = (id: string, patch: Partial<Pair>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div className={`pair-editor ${secretControl ? "with-secrets" : ""}`}>
      <div className="pair-heading">
        <span />
        <span>{t("key")}</span>
        <span>{t("value")}</span>
        {secretControl && <span>{t("secret")}</span>}
        <span />
      </div>
      {rows.map((row) => (
        <div className="pair-row" key={row.id}>
          <input
            aria-label={`${t("key")} ${row.key} enabled`}
            type="checkbox"
            checked={row.enabled}
            onChange={(e) => update(row.id, { enabled: e.target.checked })}
          />
          <input
            aria-label={t("key")}
            placeholder={t("key")}
            value={row.key}
            onChange={(e) => update(row.id, { key: e.target.value })}
            spellCheck={false}
          />
          <input
            aria-label={t("value")}
            type={row.secret ? "password" : "text"}
            placeholder={t("value")}
            value={row.value}
            onChange={(e) => update(row.id, { value: e.target.value })}
            spellCheck={false}
          />
          {secretControl && (
            <button
              type="button"
              className={`icon-button ${row.secret ? "secret-active" : ""}`}
              aria-label={t("secret")}
              aria-pressed={!!row.secret}
              onClick={() => update(row.id, { secret: !row.secret })}
            >
              <LockKeyhole size={13} />
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label={t("delete")}
            onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="text-button add-row"
        onClick={() => onChange([...rows, pair()])}
      >
        <Plus size={14} />
        {t("addRow")}
      </button>
    </div>
  );
}

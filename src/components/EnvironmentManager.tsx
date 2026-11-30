import { useMemo, useRef, useState } from "react";
import { Check, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useStore } from "../lib/store";
import { mergeVariables, pair, type Environment, type Pair } from "../lib/models";
import PairEditor from "./PairEditor";
import EnvironmentIcon from "./EnvironmentIcon";
import { environmentIcons } from "../lib/environment-appearance";

const colorPresets = [
  "#71ad82",
  "#5b8def",
  "#e09f3e",
  "#a145b2",
  "#e06c75",
  "#38b2ac",
];

type Props = {
  onClose?: () => void;
  onSaved?: () => void;
};

export default function EnvironmentManager({ onClose, onSaved }: Props) {
  const store = useStore();
  const { t } = useTranslation();
  const nameRef = useRef<HTMLInputElement>(null);

  const [environments, setEnvironments] = useState<Environment[]>(() =>
    structuredClone(store.environments),
  );
  const [environmentId, setEnvironmentId] = useState<string>(
    () => store.environmentId,
  );
  const [globalVariables, setGlobalVariables] = useState<Pair[]>(() =>
    structuredClone(store.globalVariables),
  );
  const [localVariables, setLocalVariables] = useState<Pair[]>(() =>
    structuredClone(store.localVariables),
  );
  const [scope, setScope] = useState<
    "environment" | "globals" | "locals" | "resolved"
  >("environment");

  const environment = environments.find((e) => e.id === environmentId);

  const isDirty = useMemo(
    () =>
      environmentId !== store.environmentId ||
      JSON.stringify(environments) !== JSON.stringify(store.environments) ||
      JSON.stringify(globalVariables) !== JSON.stringify(store.globalVariables) ||
      JSON.stringify(localVariables) !== JSON.stringify(store.localVariables),
    [
      environmentId,
      environments,
      globalVariables,
      localVariables,
      store.environmentId,
      store.environments,
      store.globalVariables,
      store.localVariables,
    ],
  );

  const resolvedRows = useMemo(
    () =>
      mergeVariables(
        globalVariables,
        environment?.variables ?? [],
        localVariables,
      ),
    [globalVariables, environment?.variables, localVariables],
  );

  function handleAddEnvironment() {
    const created: Environment = {
      id: crypto.randomUUID(),
      name: `${t("environment")} ${environments.length + 1}`,
      variables: [pair()],
      color: "#71ad82",
      icon: "globe",
    };
    setEnvironments((prev) => [...prev, created]);
    setEnvironmentId(created.id);
    setScope("environment");
    requestAnimationFrame(() => {
      nameRef.current?.focus();
      nameRef.current?.select();
    });
  }

  function handleRemoveEnvironment() {
    if (!environment) return;
    const remaining = environments.filter((e) => e.id !== environment.id);
    setEnvironments(remaining);
    setEnvironmentId(remaining[0]?.id ?? "");
  }

  function updateEnvironment(patch: Partial<Environment>) {
    if (!environment) return;
    setEnvironments((prev) =>
      prev.map((e) => (e.id === environment.id ? { ...e, ...patch } : e)),
    );
  }

  function handleSave() {
    const cleaned = environments.map((env, index) => ({
      ...env,
      name: env.name.trim() || `${t("environment")} ${index + 1}`,
    }));
    const validId = cleaned.some((env) => env.id === environmentId)
      ? environmentId
      : "";
    store.saveEnvironmentsState({
      environments: cleaned,
      environmentId: validId,
      globalVariables,
      localVariables,
    });
    if (onSaved) onSaved();
    else onClose?.();
  }

  const activeColor = environment?.color ?? "#71ad82";
  const activeIcon = environment?.icon ?? "globe";
  const rows =
    scope === "globals"
      ? globalVariables
      : scope === "locals"
        ? localVariables
        : environment?.variables ?? [];

  return (
    <div className="environment-manager">
      <div className="environment-toolbar">
        <div className="environment-selector">
          <span className="environment-preview-badge" aria-hidden="true">
            <EnvironmentIcon environment={environment ?? {}} />
          </span>
          <select
            aria-label={t("environment")}
            value={environmentId}
            onChange={(e) => setEnvironmentId(e.target.value)}
          >
            <option value="">{t("noEnvironment")}</option>
            {environments.map((e) => (
              <option value={e.id} key={e.id}>
                {e.name || t("environment")}
              </option>
            ))}
          </select>
        </div>
        <div className="environment-toolbar-actions">
          <button
            type="button"
            className="text-button action-button environment-add-button"
            onClick={handleAddEnvironment}
          >
            <Plus size={15} />
            <span>{t("newEnvironment")}</span>
          </button>
          <button
            type="button"
            className="icon-button action-icon-button environment-delete-button"
            disabled={!environment}
            aria-label={t("deleteEnvironment")}
            title={t("deleteEnvironment")}
            onClick={handleRemoveEnvironment}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {environment && (
        <section className="environment-card" aria-label={t("environment")}>
          <label className="dialog-field environment-name-field">
            <span>{t("environmentName")}</span>
            <input
              ref={nameRef}
              className="environment-name"
              aria-label={t("environmentName")}
              placeholder={t("environmentNamePlaceholder")}
              maxLength={64}
              value={environment.name}
              onChange={(e) => updateEnvironment({ name: e.target.value })}
            />
          </label>
          <div className="environment-appearance-grid">
            <div className="environment-appearance-group">
              <span className="appearance-label">{t("environmentIcon")}</span>
              <div
                className="environment-icon-grid"
                role="group"
                aria-label={t("environmentIcon")}
              >
                {environmentIcons.map((icon) => {
                  const selected = activeIcon === icon;
                  return (
                    <button
                      key={icon}
                      type="button"
                      className={`environment-icon-option ${selected ? "active" : ""}`}
                      aria-label={t(`environmentIcon_${icon}`)}
                      aria-pressed={selected}
                      title={t(`environmentIcon_${icon}`)}
                      onClick={() => updateEnvironment({ icon })}
                    >
                      <EnvironmentIcon
                        environment={{ icon, color: activeColor }}
                        muted={!selected}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="environment-appearance-group">
              <span className="appearance-label">{t("environmentColor")}</span>
              <div className="environment-color-controls">
                <div className="environment-color-swatches">
                  {colorPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`environment-color-swatch ${activeColor.toLowerCase() === preset ? "active" : ""}`}
                      style={{ backgroundColor: preset }}
                      aria-label={preset}
                      aria-pressed={activeColor.toLowerCase() === preset}
                      onClick={() => updateEnvironment({ color: preset })}
                    />
                  ))}
                </div>
                <label className="environment-color-custom">
                  <input
                    type="color"
                    aria-label={t("environmentColor")}
                    value={activeColor}
                    onChange={(e) => updateEnvironment({ color: e.target.value })}
                  />
                  <code>{activeColor.toUpperCase()}</code>
                </label>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="environment-variables-card">
        <div className="environment-variables-header">
          <div className="scope-tabs segmented">
            {(["environment", "globals", "locals", "resolved"] as const).map(
              (s) => (
                <button
                  key={s}
                  type="button"
                  className={scope === s ? "active" : ""}
                  onClick={() => setScope(s)}
                >
                  {t(s)}
                </button>
              ),
            )}
          </div>
          <p className="muted small environment-scope-hint">
            {t(scope === "locals" ? "localsHint" : "precedence")}
          </p>
        </div>

        {scope === "resolved" ? (
          resolvedRows.length === 0 ? (
            <p className="muted small environment-empty-variables">
              {t("noVariables")}
            </p>
          ) : (
            <div className="resolved-variables">
              {resolvedRows.map((p) => (
                <div key={p.key}>
                  <code>{p.key}</code>
                  <code>{p.secret ? "••••••••" : p.value}</code>
                  <small>
                    {localVariables.some((v) => v.enabled && v.key === p.key)
                      ? t("locals")
                      : environment?.variables.some(
                            (v) => v.enabled && v.key === p.key,
                          )
                        ? environment.name
                        : t("globals")}
                  </small>
                </div>
              ))}
            </div>
          )
        ) : scope === "environment" && !environment ? (
          <div className="environment-empty-card">
            <span className="environment-preview-badge" aria-hidden="true">
              <EnvironmentIcon environment={{}} />
            </span>
            <strong>{t("noEnvironment")}</strong>
            <p className="muted small">{t("noEnvironmentHint")}</p>
            <button
              type="button"
              className="text-button action-button action-primary"
              onClick={handleAddEnvironment}
            >
              <Plus size={15} />
              <span>{t("newEnvironment")}</span>
            </button>
          </div>
        ) : (
          <PairEditor
            secretControl
            rows={rows}
            onChange={(variables) =>
              scope === "globals"
                ? setGlobalVariables(variables)
                : scope === "locals"
                  ? setLocalVariables(variables)
                  : updateEnvironment({ variables })
            }
          />
        )}
      </section>

      <div className="environment-note">
        <ShieldCheck size={16} />
        <span>{t("secretHint")}</span>
      </div>

      <div className="environment-footer">
        <span className="muted small environment-dirty-status">
          {isDirty ? t("unsavedChanges") : t("saved")}
        </span>
        <div className="dialog-form-actions">
          {onClose && (
            <button
              type="button"
              className="text-button action-button"
              onClick={onClose}
            >
              {t("cancel")}
            </button>
          )}
          <button
            type="button"
            className="text-button action-button action-primary"
            onClick={handleSave}
          >
            <Check size={15} />
            {t("save")}
          </button>
        </div>
      </div>
    </div>
  );
}

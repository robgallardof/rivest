import { useState } from "react";
import { Plus, Trash2, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useStore } from "../lib/store";
import { mergeVariables } from "../lib/models";
import PairEditor from "./PairEditor";
import EnvironmentIcon from "./EnvironmentIcon";
import { environmentIcons } from "../lib/environment-appearance";
export default function EnvironmentManager() {
  const store = useStore(),
    { t } = useTranslation();
  const [scope, setScope] = useState<
    "environment" | "globals" | "locals" | "resolved"
  >("environment");
  const environment = store.environments.find(
    (e) => e.id === store.environmentId,
  )!;
  const rows =
    scope === "globals"
      ? store.globalVariables
      : scope === "locals"
        ? store.localVariables
        : environment.variables;
  return (
    <div className="environment-manager">
      <div className="environment-select">
        <select
          aria-label={t("environment")}
          value={store.environmentId}
          onChange={(e) => store.setEnvironment(e.target.value)}
        >
          {store.environments.map((e) => (
            <option value={e.id} key={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <button className="text-button" onClick={store.addEnvironment}>
          <Plus size={14} />
          {t("newEnvironment")}
        </button>
        <button
          className="icon-button"
          disabled={store.environments.length === 1}
          aria-label={t("deleteEnvironment")}
          onClick={() => store.removeEnvironment(environment.id)}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <input
        className="environment-name"
        aria-label={t("environmentName")}
        value={environment.name}
        onChange={(e) =>
          store.saveEnvironment({ ...environment, name: e.target.value })
        }
      />
      <div className="environment-appearance">
        <EnvironmentIcon environment={environment} />
        <label>{t("environmentColor")}<input type="color" value={environment.color ?? "#71ad82"}
          onChange={(e) => store.saveEnvironment({ ...environment, color: e.target.value })} /></label>
        <label>{t("environmentIcon")}<select value={environment.icon ?? "globe"}
          onChange={(e) => store.saveEnvironment({ ...environment, icon: environmentIcons.find((icon) => icon === e.target.value) })}>
          {environmentIcons.map((icon) => <option key={icon} value={icon}>{t(`environmentIcon_${icon}`)}</option>)}
        </select></label>
      </div>
      <div className="scope-tabs segmented">
        {(["environment", "globals", "locals", "resolved"] as const).map(
          (s) => (
            <button
              key={s}
              className={scope === s ? "active" : ""}
              onClick={() => setScope(s)}
            >
              {t(s)}
            </button>
          ),
        )}
      </div>
      <p className="muted small">
        {t(scope === "locals" ? "localsHint" : "precedence")}
      </p>
      {scope === "resolved" ? (
        <div className="resolved-variables">
          {mergeVariables(
            store.globalVariables,
            environment.variables,
            store.localVariables,
          ).map((p) => (
            <div key={p.key}>
              <code>{p.key}</code>
              <code>{p.secret ? "••••••••" : p.value}</code>
              <small>
                {store.localVariables.some((v) => v.enabled && v.key === p.key)
                  ? t("locals")
                  : environment.variables.some(
                        (v) => v.enabled && v.key === p.key,
                      )
                    ? environment.name
                    : t("globals")}
              </small>
            </div>
          ))}
        </div>
      ) : (
        <PairEditor
          secretControl
          rows={rows}
          onChange={(variables) =>
            scope === "globals"
              ? store.setGlobals(variables)
              : scope === "locals"
                ? store.setLocals(variables)
                : store.saveEnvironment({ ...environment, variables })
          }
        />
      )}
      <div className="environment-note">
        <ShieldCheck size={16} />
        {t("secretHint")}
      </div>
    </div>
  );
}

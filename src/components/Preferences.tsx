import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MAX_TIMEOUT_MS } from "../lib/models";
import { changeColorMode, cursorStyles, fontSizes, isLightTheme, type ColorMode, type CursorStyle, type Language } from "../lib/profile";
import PaletteEditor from "./PaletteEditor";
import { themes, useStore, type Theme } from "../lib/store";

const timeoutPresets = [5000, 15000, 30000, 60000, 120000, 300000, 600000, 1800000, 3600000];

export default function Preferences() {
  const s = useStore(),
    { t } = useTranslation();
  const timeoutMs = s.preferences.timeoutMs;
  const [custom, setCustom] = useState(timeoutMs !== 0 && !timeoutPresets.includes(timeoutMs));
  const [seconds, setSeconds] = useState(String((timeoutMs || 30000) / 1000));
  const [invalidTimeout, setInvalidTimeout] = useState(false);
  return (
    <div className="preferences">
      <label>
        {t("colorMode")}
        <select
          value={isLightTheme(s.theme, s.preferences.palette?.scheme, s.preferences.colorMode) ? "light" : "dark"}
          onChange={(e) => s.configure(changeColorMode(s.theme, s.preferences, e.target.value as ColorMode))}
        >
          <option value="dark">{t("dark")}</option>
          <option value="light">{t("light")}</option>
        </select>
      </label>
      <label>
        {t("visualTheme")}
        <select value={s.theme === "light" ? "dark" : s.theme} onChange={(event) => {
          const mode = isLightTheme(s.theme, s.preferences.palette?.scheme, s.preferences.colorMode) ? "light" : "dark";
          const next = event.target.value as Theme;
          s.setTheme(next);
          s.configure({ ...changeColorMode(next, s.preferences, mode), accent: "mint" });
        }}>
          {themes.filter((theme) => theme !== "light").map((theme) => <option value={theme} key={theme}>{theme === "dark" ? "Rivest" : t(theme)}</option>)}
        </select>
      </label>
      {s.theme === "custom" && <PaletteEditor />}
      <label>
        {t("cursorStyle")}
        <select value={s.preferences.cursorStyle ?? "auto"} onChange={(event) => s.configure({ cursorStyle: event.target.value as CursorStyle })}>
          {cursorStyles.map((style) => <option key={style} value={style}>{t(`cursor_${style}`)}</option>)}
        </select>
      </label>
      <label>
        {t("language")}
        <select
          value={s.language}
          onChange={(e) => s.setLanguage(e.target.value as Language)}
        >
          <option value="es">Español</option>
          <option value="en">English</option>
          <option value="de">Deutsch</option>
          <option value="it">Italiano</option>
          <option value="pt">Português</option>
          <option value="fr">Français</option>
        </select>
      </label>
      <label>
        {t("density")}
        <select
          value={s.preferences.density}
          onChange={(e) =>
            s.configure({
              density: e.target.value as typeof s.preferences.density,
            })
          }
        >
          <option value="comfortable">{t("comfortable")}</option>
          <option value="compact">{t("compact")}</option>
        </select>
      </label>
      <label>
        {t("layout")}
        <select
          value={s.preferences.layout}
          onChange={(e) =>
            s.configure({
              layout: e.target.value as typeof s.preferences.layout,
            })
          }
        >
          <option value="stacked">{t("stacked")}</option>
          <option value="columns">{t("columns")}</option>
        </select>
      </label>
      <label>
        {t("appFont")}
        <select
          value={s.preferences.fontSize}
          onChange={(e) => s.configure({ fontSize: Number(e.target.value) })}
        >
          {fontSizes.map((v) => (
            <option key={v} value={v}>
              {v} px
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("timeout")}
        <select
          value={custom ? "custom" : timeoutMs}
          onChange={(e) => {
            const isCustom = e.target.value === "custom";
            setCustom(isCustom);
            setInvalidTimeout(false);
            if (isCustom) setSeconds(String((timeoutMs || 30000) / 1000));
            else s.configure({ timeoutMs: Number(e.target.value) });
          }}
        >
          {timeoutPresets.map((v) => (
            <option key={v} value={v}>
              {v < 60000 ? `${v / 1000} s` : `${v / 60000} min`}
            </option>
          ))}
          <option value="0">{t("timeoutUnlimited")}</option>
          <option value="custom">{t("timeoutCustom")}</option>
        </select>
      </label>
      {custom && (
        <form className="custom-timeout" noValidate onSubmit={(event) => {
          event.preventDefault();
          const ms = Math.round(Number(seconds) * 1000);
          const valid = Number.isInteger(ms) && ms > 0 && ms <= MAX_TIMEOUT_MS;
          setInvalidTimeout(!valid);
          if (valid) s.configure({ timeoutMs: ms });
        }}>
          <label htmlFor="custom-timeout-seconds">{t("timeoutSeconds")}</label>
          <input
            id="custom-timeout-seconds"
            type="number"
            min={0.001}
            max={MAX_TIMEOUT_MS / 1000}
            step={0.001}
            value={seconds}
            aria-invalid={invalidTimeout}
            aria-describedby="timeout-feedback"
            onChange={(event) => { setSeconds(event.target.value); setInvalidTimeout(false); }}
          />
          <button className="text-button" type="submit">{t("timeoutApply")}</button>
          <p id="timeout-feedback" role="status">
            {invalidTimeout
              ? t("timeoutInvalid", { max: MAX_TIMEOUT_MS / 1000 })
              : t("timeoutActive", { value: timeoutMs === 0 ? t("timeoutUnlimited") : `${timeoutMs / 1000} s` })}
          </p>
        </form>
      )}
    </div>
  );
}

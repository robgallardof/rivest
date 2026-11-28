import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { changeColorMode, defaultPalette, exportPalette, paletteTokens, parsePalette } from "../lib/profile";
import { useStore } from "../lib/store";

export default function PaletteEditor() {
  const { t } = useTranslation();
  const palette = useStore((s) => s.preferences.palette) ?? defaultPalette;
  const configure = useStore((s) => s.configure);
  const preferences = useStore((s) => s.preferences);
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  return <fieldset className="palette-editor">
    <legend>{t("themeCustom")}</legend>
    <label>{t("baseStyle")}<select value={palette.scheme} onChange={(event) => configure(changeColorMode("custom", preferences, event.target.value === "light" ? "light" : "dark"))}>
      <option value="dark">{t("dark")}</option><option value="light">{t("light")}</option>
    </select></label>
    <div className="palette-choices">
      {paletteTokens.map((token) => <label key={token}>{t(`color_${token}`)}
        <input type="color" value={palette.colors[token]} onChange={(event) => configure({ palette: { ...palette, colors: { ...palette.colors, [token]: event.target.value } } })} />
      </label>)}
    </div>
    <div className="profile-actions">
      <button className="text-button" type="button" onClick={() => fileInput.current?.click()}>{t("themeImport")}</button>
      <button className="text-button" type="button" onClick={() => {
        const url = URL.createObjectURL(new Blob([exportPalette(palette)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "rivet-theme.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>{t("themeExport")}</button>
    </div>
    <input type="file" hidden accept=".json,application/json" ref={fileInput} onChange={async (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      try {
        if (file.size > 16 * 1024) throw new Error("Theme file too large");
        const imported = parsePalette(await file.text());
        configure({ palette: imported, colorMode: imported.scheme });
        setError(false);
      } catch { setError(true); }
    }} />
    {error && <p role="alert">{t("themeImportError")}</p>}
  </fieldset>;
}

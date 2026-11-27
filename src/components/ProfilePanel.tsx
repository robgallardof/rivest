import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { exportProfile, parseProfile, profileName } from "../lib/profile";
import { useStore } from "../lib/store";

export default function ProfilePanel() {
  const { t } = useTranslation();
  const store = useStore();
  const active = store.profiles.find((profile) => profile.id === store.activeProfileId);
  const [name, setName] = useState(active?.name ?? "");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function load(file: File) {
    try {
      if (file.size > 64 * 1024) throw new Error("Profile file too large");
      const { name, ...settings } = parseProfile(await file.text());
      store.addProfile(name, settings);
      setName(name);
      setError("");
    } catch {
      setError(t("profileImportError"));
    }
  }

  function download() {
    if (!active) return;
    const data = exportProfile({ name: active.name, theme: store.theme, language: store.language, preferences: store.preferences });
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "rivet-profile.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="profile-panel">
    {active && <label>
      {t("profileActive")}
      <select value={active.id} onChange={(event) => {
        store.switchProfile(event.target.value);
        setName(store.profiles.find((profile) => profile.id === event.target.value)?.name ?? "");
        setError("");
      }}>
        {store.profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
      </select>
    </label>}
    <form onSubmit={(event) => {
      event.preventDefault();
      const result = profileName.safeParse(name);
      if (!result.success) { setError(t("profileNameError")); return; }
      if (active) store.renameProfile(result.data);
      else store.addProfile(result.data);
      setName(result.data);
      setError("");
    }}>
      <label>{t("profileName")}<input value={name} maxLength={40} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
      <div className="profile-actions">
        <button className="text-button" type="submit">{t(active ? "profileRename" : "profileCreate")}</button>
        {active && <button className="text-button" type="button" onClick={() => {
          const result = profileName.safeParse(name);
          if (!result.success || result.data === active.name) { setError(t("profileNewName")); return; }
          store.addProfile(result.data);
          setName(result.data);
          setError("");
        }}>{t("profileCreate")}</button>}
      </div>
    </form>
    <div className="profile-actions">
      <button className="text-button" type="button" onClick={() => fileInput.current?.click()}>{t("profileImport")}</button>
      {active && <button className="text-button" type="button" onClick={download}>{t("profileExport")}</button>}
    </div>
    <input type="file" ref={fileInput} accept=".json,application/json" hidden onChange={(event) => {
      const file = event.target.files?.[0];
      if (file) void load(file);
      event.target.value = "";
    }} />
    {error && <p role="alert" className="error-banner">{error}</p>}
  </div>;
}

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownToLine, ArrowUpFromLine, Check, Trash2, UserPlus, UserRound } from "lucide-react";
import { exportProfile, parseProfile, profileName } from "../lib/profile";
import { useStore } from "../lib/store";

export default function ProfilePanel({ onboarding, onFinish }: { onboarding: boolean; onFinish: () => void }) {
  const { t } = useTranslation();
  const store = useStore();
  const active = store.profiles.find((profile) => profile.id === store.activeProfileId);
  const [name, setName] = useState(active?.name ?? "");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(active?.name ?? "");
    setError("");
  }, [active?.id, active?.name]);

  async function load(file: File) {
    try {
      if (file.size > 64 * 1024) throw new Error("Profile file too large");
      const { name, ...settings } = parseProfile(await file.text());
      store.addProfile(name, settings);
      setName(name);
      setError("");
      if (onboarding) onFinish();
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
    link.download = "rivest-profile.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const modeClass = onboarding ? "profile-onboarding" : active ? "profile-manage" : "profile-setup";

  return (
    <div className={`profile-panel ${modeClass}`}>
      {!active ? (
        <div className="profile-hero">
          <span className="profile-welcome-icon" aria-hidden="true">
            <img src="/rivet.svg" alt="" />
          </span>
          <div className="profile-hero-copy">
            <strong>Rivest</strong>
            <small>{t("local")}</small>
          </div>
        </div>
      ) : (
        <div className="active-profile-card">
          <span className="profile-welcome-icon" aria-hidden="true">
            <UserRound size={20} />
          </span>
          <label className="active-profile-select">
            <span>{t("profileActive")}</span>
            <select
              value={active.id}
              onChange={(event) => {
                store.switchProfile(event.target.value);
                setName(store.profiles.find((profile) => profile.id === event.target.value)?.name ?? "");
                setError("");
              }}
            >
              {store.profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.name}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="icon-button profile-delete-btn"
            aria-label={t("profileDelete")}
            title={t("profileDelete")}
            onClick={() => store.removeProfile(active.id)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}
      <form
        className="profile-form"
        onSubmit={(event) => {
          event.preventDefault();
          const result = profileName.safeParse(name);
          if (!result.success) {
            setError(t("profileNameError"));
            return;
          }
          if (active) store.renameProfile(result.data);
          else {
            store.addProfile(result.data);
            if (onboarding) onFinish();
          }
          setName(result.data);
          setError("");
        }}
      >
        <label className="profile-field">
          <span>{t("profileName")}</span>
          <input
            value={name}
            maxLength={40}
            autoComplete="off"
            placeholder={t("profileNamePlaceholder")}
            aria-invalid={!!error}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError("");
            }}
          />
        </label>
        <div className={`profile-actions ${active ? "profile-actions-pair" : "profile-actions-single"}`}>
          <button className="text-button action-button action-primary" type="submit">
            <Check size={16} />
            {t(active ? "profileRename" : "profileCreate")}
          </button>
          {active && (
            <button
              className="text-button action-button"
              type="button"
              onClick={() => {
                const result = profileName.safeParse(name);
                if (!result.success || result.data === active.name) {
                  setError(t("profileNewName"));
                  return;
                }
                store.addProfile(result.data);
                setName(result.data);
                setError("");
              }}
            >
              <UserPlus size={16} />
              {t("profileCreate")}
            </button>
          )}
        </div>
      </form>
      <div className={`profile-actions profile-secondary-actions ${active ? "profile-actions-pair" : "profile-actions-single"}`}>
        <button className="text-button action-button" type="button" onClick={() => fileInput.current?.click()}>
          <ArrowUpFromLine size={16} />
          {t("profileImport")}
        </button>
        {active && (
          <button className="text-button action-button" type="button" onClick={download}>
            <ArrowDownToLine size={16} />
            {t("profileExport")}
          </button>
        )}
        {onboarding && (
          <button type="button" className="text-button profile-skip" onClick={onFinish}>
            {t("continueWithoutProfile")}
          </button>
        )}
      </div>
      <input
        type="file"
        ref={fileInput}
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void load(file);
          event.target.value = "";
        }}
      />
      {error && <p role="alert" className="error-banner profile-error">{error}</p>}
    </div>
  );
}

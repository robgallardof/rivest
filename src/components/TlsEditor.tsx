import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isTauri } from "../lib/bridge";

const MAX_CERTIFICATE_BYTES = 128 * 1024;
const CERTIFICATE = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/;
const PRIVATE_KEY = /-----BEGIN [^\r\n]*PRIVATE KEY-----/;

export default function TlsEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  if (!isTauri()) return <p className="muted small">{t("previewCaUnsupported")}</p>;

  async function loadFile(file: File) {
    try {
      if (file.size > MAX_CERTIFICATE_BYTES) throw new Error("Certificate exceeds limit");
      const pem = (await file.text()).trim();
      if (!CERTIFICATE.test(pem) || PRIVATE_KEY.test(pem)) throw new Error("Invalid PEM");
      onChange(pem);
      setInvalid(false);
    } catch {
      setInvalid(true);
    }
  }

  return (
    <div className="tls-editor">
      <label htmlFor="tls-ca-pem">{t("tlsCaLabel")}</label>
      <p className="muted small" id="tls-ca-hint">{t("tlsCaHint")}</p>
      <textarea
        id="tls-ca-pem"
        value={value}
        aria-describedby="tls-ca-hint"
        placeholder="-----BEGIN CERTIFICATE-----"
        spellCheck={false}
        rows={3}
        onChange={(event) => {
          const pem = event.target.value;
          if (new TextEncoder().encode(pem).length > MAX_CERTIFICATE_BYTES || PRIVATE_KEY.test(pem)) {
            setInvalid(true);
            return;
          }
          onChange(pem);
          setInvalid(false);
        }}
      />
      <input
        type="file"
        accept=".pem,.crt,.cer"
        hidden
        ref={input}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void loadFile(file);
          event.target.value = "";
        }}
      />
      <div className="tls-actions">
        <button className="text-button" onClick={() => input.current?.click()}>{t("tlsCaChoose")}</button>
        {value && (
          <button className="text-button" onClick={() => { onChange(""); setInvalid(false); }}>
            {t("tlsCaClear")}
          </button>
        )}
      </div>
      {invalid && <p role="alert" className="error-banner">{t("tlsCaFileError")}</p>}
    </div>
  );
}

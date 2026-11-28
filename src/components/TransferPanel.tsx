import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  TriangleAlert,
} from "lucide-react";
import { useStore } from "../lib/store";
import {
  exportWorkspace,
  parseImport,
  type ExportFormat,
  type ImportResult,
} from "../lib/interchange";
export default function TransferPanel() {
  const { t } = useTranslation(),
    s = useStore(),
    file = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<ExportFormat>("rivet"),
    [preview, setPreview] = useState<ImportResult | null>(null),
    [error, setError] = useState(""),
    [done, setDone] = useState(false);
  const [curl, setCurl] = useState("");
  async function read(files: FileList | null) {
    if (!files) return;
    setError("");
    setDone(false);
    try {
      const results = await Promise.all(
        [...files].map(async (f) => parseImport(await f.text(), f.name)),
      );
      setPreview({
        format: [...new Set(results.map((r) => r.format))].join(", "),
        requests: results.flatMap((r) => r.requests),
        environments: results.flatMap((r) => r.environments),
        warnings: results.flatMap((r) => r.warnings),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  function download() {
    for (const artifact of exportWorkspace(
      format,
      s.requests,
      s.environments,
    )) {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(artifact.data, null, 2)], {
          type: "application/json",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = artifact.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
  }
  return (
    <div className="transfer-panel">
      <div
        className="import-dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void read(e.dataTransfer.files);
        }}
      >
        <ArrowDownToLine size={24} />
        <h3>{t("bringWorkspace")}</h3>
        <p>
          Postman v2 · Thunder Client · Insomnia v4 JSON · OpenAPI JSON · Rivest
          · .env
        </p>
        <button className="send-button" onClick={() => file.current?.click()}>
          {t("selectFiles")}
        </button>
        <input
          ref={file}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            void read(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <div className="curl-import">
        <label htmlFor="curl-command">{t("pasteCurl")}</label>
        <textarea
          id="curl-command"
          value={curl}
          onChange={(e) => setCurl(e.target.value)}
          placeholder="curl https://api.example.com/users -H 'Accept: application/json'"
        />
        <button
          className="text-button"
          disabled={!curl.trim()}
          onClick={() => {
            try {
              setPreview(parseImport(curl, "curl.txt"));
              setDone(false);
              setError("");
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          {t("previewImport")}
        </button>
      </div>
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <div className="import-preview">
          <strong>{preview.format}</strong>
          <p>
            {preview.requests.length} {t("requestCount")} ·{" "}
            {preview.environments.length} {t("environments")}
          </p>
          {preview.warnings.length > 0 && (
            <div className="import-warnings">
              <TriangleAlert size={16} />
              <div>
                <strong>{t("migrationNotes")}</strong>
                {preview.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            </div>
          )}
          <button
            disabled={done}
            className="send-button"
            onClick={() => {
              s.importRequests(preview.requests);
              s.importEnvironments(preview.environments);
              if (preview.requests[0]) s.open(preview.requests[0].id);
              setDone(true);
            }}
          >
            {done ? (
              <>
                <Check size={14} />
                {t("imported")}
              </>
            ) : (
              t("confirmImport")
            )}
          </button>
        </div>
      )}
      <div className="export-section">
        <h3>
          <ArrowUpFromLine size={17} />
          {t("export")}
        </h3>
        <div>
          <select
            aria-label={t("exportFormat")}
            value={format}
            onChange={(e) => setFormat(e.target.value as ExportFormat)}
          >
            <option value="rivet">Rivest workspace</option>
            <option value="postman">
              Postman collection v2.1 + environments
            </option>
            <option value="thunder">Thunder Client + environments</option>
            <option value="insomnia">Insomnia v4 JSON</option>
          </select>
          <button className="text-button" onClick={download}>
            {t("download")}
          </button>
        </div>
        <p className="muted small">{t("exportSecretsHint")}</p>
      </div>
    </div>
  );
}

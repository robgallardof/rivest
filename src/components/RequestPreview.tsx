import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useStore } from "../lib/store";
import { mergeVariables, prepareRequest } from "../lib/models";
import { snippet, type SnippetLanguage } from "../lib/snippets";
export default function RequestPreview() {
  const { t } = useTranslation(),
    s = useStore();
  const [language, setLanguage] = useState<SnippetLanguage>("curl"),
    [copied, setCopied] = useState(false);
  const r = s.requests.find((r) => r.id === s.activeId)!;
  let code = "";
  try {
    const env = s.environments.find((e) => e.id === s.environmentId);
    code = snippet(
      prepareRequest(
        r,
        mergeVariables(s.globalVariables, env?.variables ?? [], s.localVariables),
        s.preferences.timeoutMs,
      ),
      language,
    );
  } catch (e) {
    return <p className="error-banner">{String(e)}</p>;
  }
  return (
    <div className="snippet-preview">
      <div className="snippet-toolbar">
        <select
          aria-label={t("snippetLanguage")}
          value={language}
          onChange={(e) => setLanguage(e.target.value as SnippetLanguage)}
        >
          <option value="curl">cURL</option>
          <option value="javascript">JavaScript · fetch</option>
          <option value="csharp">C# · HttpClient</option>
          <option value="python">Python · requests</option>
        </select>
        <button
          className="text-button"
          onClick={() => {
            void navigator.clipboard.writeText(code).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}{" "}
          {t(copied ? "copied" : "copy")}
        </button>
      </div>
      <p className="muted small">{t("resolvedSecretsHint")}</p>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

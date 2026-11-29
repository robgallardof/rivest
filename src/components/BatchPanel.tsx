import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { counterValue, prepareBatchCase, runBatch, type Counter, type RunResult } from "../lib/batch-runner";
import { executeRequest } from "../lib/transport";
import { type ApiResponse, type Pair, type Request } from "../lib/models";
import { parseJson } from "../lib/json-data";
import { evaluateChecks } from "../lib/checks";

export default function BatchPanel({ request, variables, timeoutMs, onInspect }: {
  request: Request; variables: Pair[]; timeoutMs: number; onInspect: (response: ApiResponse) => void;
}) {
  const { t } = useTranslation();
  const [count, setCount] = useState(100);
  const [concurrency, setConcurrency] = useState(1);
  const [payloads, setPayloads] = useState("");
  const [counter, setCounter] = useState<Counter>({ start: 1, step: 1, width: 0, prefix: "", suffix: "" });
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [results, setResults] = useState<RunResult<ApiResponse>[]>([]);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function start() {
    if (running) return;
    let inputs: unknown[];
    try {
      if (!Number.isInteger(count) || count < 1 || count > 500 || !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 100) throw new Error();
      if (payloads.trim()) {
        if (["GET", "HEAD"].includes(request.method) || payloads.length > 1_000_000) throw new Error();
        const parsed: unknown = parseJson(payloads);
        if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 500) throw new Error();
        inputs = parsed;
      } else inputs = Array.from({ length: count });
      counterValue(counter, inputs.length - 1);
      // Validate the first request before sending anything.
      prepareBatchCase(request, variables, timeoutMs, counter, 0, inputs[0]);
    } catch { setError(t("batchInvalid")); return; }
    const abort = new AbortController();
    controller.current = abort;
    setRunning(true); setError(""); setResults([]); setProgress({ completed: 0, total: inputs.length });
    const snapshot = structuredClone(request);
    const scopes = structuredClone(variables);
    try {
      const output = await runBatch(inputs, concurrency, abort.signal, async (payload, index, signal) => {
        try { return await executeRequest(prepareBatchCase(snapshot, scopes, timeoutMs, counter, index, payload), signal); }
        finally { setProgress((current) => ({ ...current, completed: current.completed + 1 })); }
      });
      setResults(output);
    } catch { setError(t("batchInvalid")); }
    finally { setRunning(false); controller.current = null; }
  }

  const counterText = { counter: "{{counter}}" };
  return <div className="batch-panel">
    <details><summary>{t("batchGuide")}</summary><p>{t("batchGuideText", counterText)}</p></details>
    <div className="batch-grid">
      <label>{t("batchCount")}<input type="number" min="1" max="500" value={count} disabled={running || !!payloads.trim()} onChange={(event) => setCount(Number(event.target.value))} /></label>
      <label>{t("batchConcurrency")}<input type="number" min="1" max="100" value={concurrency} disabled={running} onChange={(event) => setConcurrency(Number(event.target.value))} /></label>
      <label>{t("batchCounterStart")}<input type="number" value={counter.start} disabled={running} onChange={(event) => setCounter({ ...counter, start: Number(event.target.value) })} /></label>
      <label>{t("batchCounterStep")}<input type="number" value={counter.step} disabled={running} onChange={(event) => setCounter({ ...counter, step: Number(event.target.value) })} /></label>
      <label>{t("batchCounterWidth")}<input type="number" min="0" max="32" value={counter.width} disabled={running} onChange={(event) => setCounter({ ...counter, width: Number(event.target.value) })} /></label>
      <label>{t("batchCounterPrefix")}<input value={counter.prefix} disabled={running} onChange={(event) => setCounter({ ...counter, prefix: event.target.value })} /></label>
      <label>{t("batchCounterSuffix")}<input value={counter.suffix} disabled={running} onChange={(event) => setCounter({ ...counter, suffix: event.target.value })} /></label>
    </div>
    {!['GET', 'HEAD'].includes(request.method) && <label className="batch-payload-label">{t("batchPayloads")}
      <textarea value={payloads} disabled={running} rows={4} aria-describedby="batch-payload-hint" onChange={(event) => setPayloads(event.target.value)} />
      <small id="batch-payload-hint">{t("batchPayloadHint", counterText)}</small>
    </label>}
    {error && <p role="alert" className="error-banner">{error}</p>}
    <div className="profile-actions">
      <button className="text-button action-button action-primary" type="button" disabled={running} onClick={() => void start()}>{t("batchRun")}</button>
      {running && <button className="text-button action-button" type="button" onClick={() => controller.current?.abort()}>{t("batchCancel")}</button>}
    </div>
    {(running || results.length > 0) && <p role="status">{t("batchProgress", progress)}</p>}
    {results.length > 0 && <ol className="batch-results">{results.map((result, index) => {
      const checks = result.status === "completed" ? evaluateChecks(request.checks, result.value) : [];
      const passedChecks = checks.filter((c) => c.passed).length;
      return <li key={index}>
        <span>
          {index + 1}. {t(result.status === "completed" ? "batchCompleted" : result.status === "failed" ? "batchFailed" : "batchCancelled")}
          {checks.length > 0 && (
            <strong className={`check-pill ${passedChecks === checks.length ? "ok" : "fail"}`}>
              {t("checksSummary", { passed: passedChecks, total: checks.length })}
            </strong>
          )}
        </span>
        {result.status === "completed" && <button className="text-button action-button" type="button" onClick={() => onInspect(result.value)}>{t("batchInspect", { index: index + 1 })} · {result.value.status} · {result.value.durationMs} ms</button>}
        {result.status === "failed" && <small>{result.error instanceof Error ? result.error.message : String(result.error)}</small>}
      </li>;
    })}</ol>}
  </div>;
}

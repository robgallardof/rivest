import { invoke, isTauri } from "./bridge";
import { type ApiResponse, prepareRequest } from "./models";
export class TransportError extends Error {
  constructor(readonly messageKey: "previewCaUnsupported" | "previewNetworkError" | "requestTimedOut") {
    super(messageKey);
  }
}

export async function executeRequest(
  request: ReturnType<typeof prepareRequest>,
  signal: AbortSignal,
): Promise<ApiResponse> {
  signal.throwIfAborted();
  if (isTauri()) {
    const id = crypto.randomUUID();
    const cancel = () => {
      void invoke("cancel_request", { id }).catch(() => {});
    };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      return await invoke<ApiResponse>("send_request", { id, request });
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  }
  if (request.caCertificatePem) throw new TransportError("previewCaUnsupported");
  const start = performance.now();
  try {
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body || undefined,
    signal: request.timeoutMs === 0
      ? signal
      : AbortSignal.any([signal, AbortSignal.timeout(request.timeoutMs)]),
  });
  const body = await response.text();
  return {
    status: response.status,
    statusText: response.statusText,
    headers: [...response.headers.entries()],
    body,
    durationMs: Math.round(performance.now() - start),
    size: new TextEncoder().encode(body).length,
  };
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError")
      throw new TransportError("requestTimedOut");
    if (error instanceof TypeError) throw new TransportError("previewNetworkError");
    throw error;
  }
}

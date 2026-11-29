import type { HistoryItem } from "./models";

export const MAX_PERSISTED_HISTORY = 50;
export const MAX_PERSISTED_BODY_CHARS = 64 * 1024;

const sensitiveHeaderPattern = /(authorization|proxy-authorization|cookie|set-cookie|api.?key|token|secret|x-auth)/i;

function truncateBody(body: string): string {
  if (body.length <= MAX_PERSISTED_BODY_CHARS) return body;
  return `${body.slice(0, MAX_PERSISTED_BODY_CHARS)}\n… [truncated for local history]`;
}

export function redactHistoryItem(item: HistoryItem): HistoryItem {
  return {
    ...item,
    request: {
      ...item.request,
      token: "",
      password: "",
      caCertificatePem: undefined,
      headers: item.request.headers.filter((header) => !sensitiveHeaderPattern.test(header.key)),
      body: truncateBody(item.request.body),
    },
    response: {
      ...item.response,
      headers: item.response.headers.filter(([key]) => !sensitiveHeaderPattern.test(key)),
      body: truncateBody(item.response.body),
    },
  };
}

export function persistHistory(items: HistoryItem[], limit = MAX_PERSISTED_HISTORY): HistoryItem[] {
  return items.slice(0, Math.max(0, limit)).map(redactHistoryItem);
}

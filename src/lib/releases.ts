import manifest from "../../package.json";
import { invoke, isTauri, listen } from "./bridge";
import { executeRequest } from "./transport";

export const appVersion = manifest.version;
const repo = "https://github.com/robgallardof/rivest";
const externalPages = { releases: `${repo}/releases/latest`, issues: `${repo}/issues`, website: "https://robertogallardo.dev/" };
type ExternalPage = keyof typeof externalPages;

export type UpdaterCapabilities = {
  canSelfUpdate: boolean;
  distribution: "desktop" | "msix" | "unsupported" | "browser";
};

export type UpdateProgress = {
  phase: "downloading" | "verifying" | "installing";
  version: string;
  downloadedBytes: number;
  totalBytes?: number | null;
};

export function openExternalPage(page: ExternalPage) {
  if (isTauri()) return invoke<void>("open_public_page", { page });
  window.open(externalPages[page], "_blank", "noopener,noreferrer");
  return Promise.resolve();
}

export async function getUpdaterCapabilities(): Promise<UpdaterCapabilities> {
  if (!isTauri()) return { canSelfUpdate: false, distribution: "browser" };
  try {
    return await invoke<UpdaterCapabilities>("updater_capabilities");
  } catch {
    return { canSelfUpdate: false, distribution: "unsupported" };
  }
}

export async function installAppUpdate(
  onProgress: (progress: UpdateProgress) => void,
): Promise<string> {
  const unlisten = await listen<UpdateProgress>("rivest-update-progress", onProgress);
  try {
    return await invoke<string>("install_update");
  } finally {
    unlisten();
  }
}

function versionParts(value: string) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value);
  return match?.slice(1).map(Number);
}

export function newerStableVersion(tag: string, installed = appVersion) {
  const candidate = versionParts(tag);
  const current = versionParts(installed);
  if (!candidate || !current || ![...candidate, ...current].every(Number.isSafeInteger)) return null;
  const difference = candidate.findIndex((part, i) => part !== current[i]);
  return difference !== -1 && candidate[difference] > current[difference] ? candidate.join(".") : null;
}

export async function checkRelease(signal: AbortSignal) {
  const response = await executeRequest({
    method: "GET",
    url: "https://api.github.com/repos/robgallardof/rivest/releases/latest",
    body: "",
    headers: [
      ["Accept", "application/vnd.github+json"],
      ["Cache-Control", "no-cache"],
      ["User-Agent", `Rivest/${appVersion}`],
    ],
    timeoutMs: 10000,
  }, signal);
  if (response.status === 403 || response.status === 429) {
    throw new Error(`GitHub API rate limit (HTTP ${response.status})`);
  }
  if (response.status !== 200) {
    throw new Error(`HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}`);
  }
  const release = JSON.parse(response.body);
  if (typeof release?.tag_name !== "string" || release.draft || release.prerelease) return null;
  return newerStableVersion(release.tag_name);
}

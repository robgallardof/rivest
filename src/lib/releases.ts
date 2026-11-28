import manifest from "../../package.json";
import { invoke, isTauri } from "./bridge";
import { executeRequest } from "./transport";

export const appVersion = manifest.version;
const repo = "https://github.com/robgallardof/rivest";
const externalPages = { releases: `${repo}/releases/latest`, issues: `${repo}/issues`, website: "https://robertogallardo.dev/" };
type ExternalPage = keyof typeof externalPages;

export function openExternalPage(page: ExternalPage) {
  if (isTauri()) return invoke<void>("open_public_page", { page });
  window.open(externalPages[page], "_blank", "noopener,noreferrer");
  return Promise.resolve();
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
    method: "GET", url: "https://api.github.com/repos/robgallardof/rivest/releases/latest", body: "",
    headers: [["Accept", "application/vnd.github+json"], ["User-Agent", `Rivest/${appVersion}`]], timeoutMs: 10000,
  }, signal);
  if (response.status === 404) return null;
  if (response.status !== 200) throw new Error("Release check failed");
  const release = JSON.parse(response.body);
  if (typeof release?.tag_name !== "string" || release.draft || release.prerelease) return null;
  return newerStableVersion(release.tag_name);
}

import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import * as Dialog from "@radix-ui/react-dialog";
import { isTauri } from "./lib/bridge";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  Braces,
  Code2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock3,
  Copy,
  FolderClosed,
  Globe2,
  Layers3,
  LoaderCircle,
  Moon,
  Menu,
  Plus,
  Search,
  Send,
  Settings2,
  CircleHelp,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  ExternalLink,
  Github,
  Download,
  RefreshCw,
  Sun,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { isLightTheme, useStore } from "./lib/store";
import {
  methods,
  newRequest,
  pair,
  prepareRequest,
  mergeVariables,
  type ApiResponse,
  type Request,
} from "./lib/models";
import { executeRequest, TransportError } from "./lib/transport";
import { bodyLanguage } from "./lib/body-language";
import TlsEditor from "./components/TlsEditor";
import PairEditor from "./components/PairEditor";
import RequestPreview from "./components/RequestPreview";
import EnvironmentManager from "./components/EnvironmentManager";
import Preferences from "./components/Preferences";
import PanelDivider from "./components/PanelDivider";
import ResponseCompare from "./components/ResponseCompare";
import JsonPreview from "./components/JsonPreview";
import JsonTable from "./components/JsonTable";
import ChecksEditor from "./components/ChecksEditor";
import { parseJson } from "./lib/json-data";
import { formatResponseBody } from "./lib/format";
import { extractJsonTable } from "./lib/json-table";
import { diagnoseRequest } from "./lib/diagnostics";
import { evaluateChecks } from "./lib/checks";
import HtmlPreview from "./components/HtmlPreview";
import EnvironmentIcon from "./components/EnvironmentIcon";
import { cursorSet } from "./lib/theme-cursor";
import { changeColorMode, defaultPalette, paletteTokens, resolvePalette } from "./lib/profile";
import {
  appVersion,
  checkRelease,
  getUpdaterCapabilities,
  installAppUpdate,
  openExternalPage,
  type UpdateProgress,
  type UpdaterCapabilities,
} from "./lib/releases";
import TransferPanel from "./components/TransferPanel";
import ProfilePanel from "./components/ProfilePanel";
import BatchPanel from "./components/BatchPanel";
import EditorSkeleton from "./components/EditorSkeleton";
const CodeEditor = lazy(() => import("./components/CodeEditor"));
type Section = "params" | "headers" | "body" | "auth" | "tls" | "checks";
export default function App() {
  const store = useStore();
  const { t, i18n } = useTranslation();
  const activeProfile = store.profiles.find((profile) => profile.id === store.activeProfileId);
  const lightTheme = isLightTheme(store.theme, store.preferences.palette?.scheme, store.preferences.colorMode);
  const initials = activeProfile?.name.split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase() ?? "R";
  const request = store.requests.find((r) => r.id === store.activeId);
  const environment = store.environments.find(
    (e) => e.id === store.environmentId,
  );
  const [navigation, setNavigation] = useState<"collections" | "history">(
    "collections",
  );
  const [search, setSearch] = useState("");
  const [section, setSection] = useState<Section>("params");
  const [responses, setResponses] = useState<Record<string, ApiResponse>>({});
  const [baselines, setBaselines] = useState<Record<string, ApiResponse>>({});
  const response = responses[store.activeId];
  const [selectedResponseTab, setResponseTab] = useState<"body" | "headers" | "jsonPreview" | "table" | "htmlPreview" | "checks">(
    "body",
  );
  const [pending, setPending] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const error = store.activeId ? (errors[store.activeId] ?? "") : "";
  const clearError = (id?: string) => {
    const target = id ?? store.activeId;
    if (!target) return;
    setErrors((prev) => {
      if (!(target in prev)) return prev;
      const next = { ...prev };
      delete next[target];
      return next;
    });
  };
  const clearResponse = (id: string) => {
    setResponses((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };
  const [notice, setNotice] = useState("");
  const [context, setContext] = useState<{ request?: Request; collection?: string; x: number; y: number } | null>(null);
  const [workspaceDraft, setWorkspaceDraft] = useState("");
  const [collapsedCollections, setCollapsedCollections] = useState<Record<string, boolean>>({});
  const [renamingCollection, setRenamingCollection] = useState<{ original: string; draft: string } | null>(null);
  const collectionRenameInput = useRef<HTMLInputElement>(null);
  const contextOpener = useRef<HTMLElement | null>(null);
  const contextMenu = useRef<HTMLDivElement>(null);
  useEffect(() => { if (context) contextMenu.current?.querySelector("button")?.focus(); }, [context]);
  useEffect(() => {
    if (!renamingCollection) return;
    requestAnimationFrame(() => {
      collectionRenameInput.current?.focus();
      collectionRenameInput.current?.select();
    });
  }, [renamingCollection?.original]);
  function toggleCollection(name: string) {
    setCollapsedCollections((prev) => ({ ...prev, [name]: !prev[name] }));
  }
  function commitCollectionRename() {
    if (!renamingCollection) return;
    const nextName = renamingCollection.draft.trim();
    const original = renamingCollection.original;
    setRenamingCollection(null);
    if (!nextName || nextName === original) return;
    store.renameCollection(original, nextName);
    setCollapsedCollections((prev) => {
      if (!(original in prev)) return prev;
      const next = { ...prev };
      next[nextName] = next[original];
      delete next[original];
      return next;
    });
  }
  function openContext(event: MouseEvent, request?: Request, collection?: string) {
    if (event.defaultPrevented) return;
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    contextOpener.current = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("button, [tabindex]") : null;
    setContext({ request, collection, x: event.clientX || bounds.left,
      y: Math.min(event.clientY || bounds.bottom, window.innerHeight - 148) });
  }
  const [releaseStatus, setUpdate] = useState<{ status: "idle" | "checking" | "current" | "failed" | "available"; version?: string; reason?: string }>({ status: "idle" });
  const [dismissedUpdate, setDismissedUpdate] = useState<string>();
  const [updaterCaps, setUpdaterCaps] = useState<UpdaterCapabilities>({ canSelfUpdate: false, distribution: "browser" });
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState("");
  const checking = useRef<AbortController | null>(null);
  const updatesSection = useRef<HTMLElement | null>(null);
  useEffect(() => {
    void getUpdaterCapabilities().then(setUpdaterCaps);
  }, []);
  const checkForUpdates = useCallback(async () => {
    if (checking.current) return;
    const controller = new AbortController();
    checking.current = controller;
    setUpdateError("");
    setUpdate({ status: "checking" });
    try {
      const version = await checkRelease(controller.signal);
      setUpdate(version ? { status: "available", version } : { status: "current" });
    } catch (e) {
      const reason = e instanceof TransportError
        ? t(e.messageKey)
        : e instanceof Error
          ? e.message
          : String(e);
      setUpdate({ status: "failed", reason });
    }
    finally { checking.current = null; }
  }, [t]);
  const startSelfUpdate = useCallback(async () => {
    if (installingUpdate) return;
    setInstallingUpdate(true);
    setUpdateError("");
    setUpdateProgress({
      phase: "downloading",
      version: releaseStatus.version ?? "",
      downloadedBytes: 0,
      totalBytes: null,
    });
    try {
      const version = await installAppUpdate((progress) => setUpdateProgress(progress));
      setUpdateProgress((current) => ({
        phase: "installing",
        version: version || current?.version || releaseStatus.version || "",
        downloadedBytes: current?.downloadedBytes ?? 0,
        totalBytes: current?.totalBytes ?? null,
      }));
    } catch (e) {
      setInstallingUpdate(false);
      setUpdateProgress(null);
      setUpdateError(e instanceof Error ? e.message : String(e));
    }
  }, [installingUpdate, releaseStatus.version]);
  const formatUpdateProgress = (progress: UpdateProgress) => {
    if (progress.phase === "verifying") return t("updateVerifying");
    if (progress.phase === "installing") return t("updateInstalling", { version: progress.version || releaseStatus.version || "" });
    if (progress.totalBytes && progress.totalBytes > 0) {
      const percent = Math.min(100, Math.round((progress.downloadedBytes / progress.totalBytes) * 100));
      return t("updateDownloading", { version: progress.version || releaseStatus.version || "", percent });
    }
    return t("updateDownloadingSize", {
      version: progress.version || releaseStatus.version || "",
      mb: (progress.downloadedBytes / (1024 * 1024)).toFixed(1),
    });
  };
  const autoCheck = Boolean(store.preferences.autoCheckUpdates);
  useEffect(() => {
    if (!autoCheck) return;
    let lastCheck = 0;
    const checkWhenVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < 4 * 60 * 60 * 1000) return;
      lastCheck = Date.now();
      void checkForUpdates();
    };
    checkWhenVisible();
    document.addEventListener("visibilitychange", checkWhenVisible);
    const timer = window.setInterval(checkWhenVisible, 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", checkWhenVisible);
      window.clearInterval(timer);
    };
  }, [autoCheck, checkForUpdates]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mapping, setMapping] = useState({ name: "", value: "", path: "", invalid: false });
  const [modal, setModal] = useState<
    "settings" | "environment" | "transfer" | "requestPreview" | "help" | "profiles" | "map" | "workspaceName" | "batch" | null
  >(() => !store.activeProfileId && !store.profilePromptDismissed ? "profiles" : null);
  const onboarding = modal === "profiles" && !activeProfile && !store.profilePromptDismissed;
  const modalDescription = (
    <Dialog.Description className="muted small modal-description">
      {modal === "batch" ? t("batchIntro", { counter: "{{counter}}" }) : modal === "map" ? t("mapDescription", { path: mapping.path }) : modal === "profiles" ? t("profileDescription") : modal === "workspaceName" ? t("workspaceRenameDescription") : modal === "help" ? t("helpIntro") : modal === "environment" ? t("authHint") : t("privacy")}
    </Dialog.Description>
  );
  const closeModal = () => {
    if (onboarding) store.dismissProfilePrompt();
    setModal(null);
  };
  useEffect(() => {
    if (modal !== "settings" || releaseStatus.status === "idle") return;
    requestAnimationFrame(() => {
      updatesSection.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }, [modal, releaseStatus.status, updateProgress?.phase, updateError]);
  const openPage = (page: Parameters<typeof openExternalPage>[0]) => void openExternalPage(page).catch(() => setNotice(t("linkFailed")));
  const [copied, setCopied] = useState(false);
  const tabStrip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = tabStrip.current;
    const active = strip?.querySelector(".request-tab.active");
    if (!strip || !active) return;
    const bounds = strip.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    if (tab.left < bounds.left) strip.scrollLeft += tab.left - bounds.left;
    else if (tab.right > bounds.right) strip.scrollLeft += tab.right - bounds.right;
  }, [store.activeId, store.openIds]);
  const controller = useRef<AbortController | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [expandedPanel, setExpandedPanel] = useState<"request" | "response" | null>(null);
  const [roomForColumns, setRoomForColumns] = useState(false);
  const uiFontSize = store.preferences.fontSize;
  useEffect(() => {
    const breakpoint = window.matchMedia(`(min-width: ${Math.round(1150 * uiFontSize / 13)}px)`);
    const updateColumns = () => setRoomForColumns(breakpoint.matches);
    updateColumns();
    breakpoint.addEventListener("change", updateColumns);
    return () => breakpoint.removeEventListener("change", updateColumns);
  }, [uiFontSize]);
  const columns = roomForColumns && store.preferences.layout === "columns";
  const sidebar = useRef<HTMLElement>(null);
  const sidebarOpener = useRef<HTMLElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const modalOpener = useRef<HTMLElement>(null);
  const mobileSidebar = () => window.matchMedia("(max-width: 800px)").matches;
  const openSidebar = (opener: HTMLElement) => {
    if (!mobileSidebar()) return;
    sidebarOpener.current = opener;
    setSidebarOpen(true);
  };
  const closeSidebar = (focusWorkspace = false) => {
    setSidebarOpen(false);
    requestAnimationFrame(() => (focusWorkspace ? workspace.current : sidebarOpener.current)?.focus());
  };
  useEffect(() => {
    if (!sidebarOpen) return;
    sidebar.current?.querySelector("input")?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setSidebarOpen(false);
      requestAnimationFrame(() => sidebarOpener.current?.focus());
    };
    const breakpoint = window.matchMedia("(max-width: 800px)");
    const onResize = () => { if (!breakpoint.matches) setSidebarOpen(false); };
    window.addEventListener("keydown", onEscape);
    breakpoint.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("keydown", onEscape);
      breakpoint.removeEventListener("change", onResize);
    };
  }, [sidebarOpen]);
  const update = (patch: Partial<Request>) => {
    if (request) store.update(request.id, patch);
  };
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = lightTheme ? "light" : "dark";
    document.documentElement.dataset.palette = resolvePalette(store.theme, lightTheme);
    document.documentElement.dataset.accent = store.preferences.accent;
    document.documentElement.dataset.density = store.preferences.density;
    document.documentElement.dataset.fontSize = String(store.preferences.fontSize);
    const style = document.documentElement.style;
    for (const token of paletteTokens) {
      if (store.theme === "custom") style.setProperty(`--${token}`, (store.preferences.palette ?? defaultPalette).colors[token]);
      else style.removeProperty(`--${token}`);
    }
    const cursor = cursorSet(store.preferences.cursorStyle ?? "auto", store.theme, lightTheme);
    const cursorFiles = { default: ["left_ptr", "auto"], pointer: ["pointing_hand", "pointer"], text: ["Text", "text"], horizontal: ["size_hor", "col-resize"], vertical: ["size_ver", "row-resize"] };
    for (const [role, [file, fallback]] of Object.entries(cursorFiles)) {
      style.setProperty(`--rivet-cursor-${role}`, cursor === "system" ? fallback : `url("${import.meta.env.BASE_URL}cursors/oxy-${cursor}/${file}.cur"), ${fallback}`);
    }
  }, [store.theme, store.preferences, lightTheme]);
  useEffect(() => {
    void i18n.changeLanguage(store.language);
    document.documentElement.lang = store.language;
  }, [store.language, i18n]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(id);
  }, [notice]);
  async function send() {
    if (!request || pending) return;
    const snapshot = structuredClone(request);
    const abort = new AbortController();
    controller.current = abort;
    clearError(snapshot.id);
    setPending(snapshot.id);
    try {
      const result = await executeRequest(
        prepareRequest(
          snapshot,
          mergeVariables(
            store.globalVariables,
            environment?.variables ?? [],
            store.localVariables,
          ),
          store.preferences.timeoutMs,
        ),
        abort.signal,
      );
      if (abort.signal.aborted) return;
      clearError(snapshot.id);
      setResponses((r) => ({ ...r, [snapshot.id]: result }));
      store.record({
        id: crypto.randomUUID(),
        request: snapshot,
        response: result,
        at: new Date().toISOString(),
      });
    } catch (e) {
      if (!abort.signal.aborted) {
        clearResponse(snapshot.id);
        const message =
          e instanceof TransportError
            ? t(e.messageKey)
            : e instanceof Error
              ? e.message
              : String(e);
        setErrors((prev) => ({ ...prev, [snapshot.id]: message }));
      }
    } finally {
      setPending(null);
      controller.current = null;
    }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || modal) return;
      if (e.key === "F1") {
        e.preventDefault();
        setModal("help");
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setNavigation("collections");
        setSidebarCollapsed(false);
        if (mobileSidebar() && !sidebarOpen && document.activeElement instanceof HTMLElement)
          openSidebar(document.activeElement);
        else requestAnimationFrame(() => sidebar.current?.querySelector("input")?.focus());
        return;
      }
      if (sidebarOpen) return;
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void send();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  function openExample(method: "GET" | "POST" | "PATCH" | "QUERY") {
    const writes = method === "POST" || method === "PATCH";
    const example = {
      ...newRequest(),
      method: method === "QUERY" ? "GET" as const : method,
      url: `https://jsonplaceholder.typicode.com/posts${method === "GET" || method === "PATCH" ? "/1" : ""}`,
      name: t({ GET: "helpExampleGet", POST: "helpExamplePost", PATCH: "helpExamplePatch", QUERY: "helpExampleQuery" }[method]),
      params: method === "QUERY" ? [pair("userId", "1")] : [],
      collection: t("helpExamples"),
      headers: writes ? [pair("Content-Type", "application/json")] : [],
      body: writes ? JSON.stringify({ title: "Hello from Rivest", userId: 1 }, null, 2) : "",
    };
    store.importRequests([example]);
    store.open(example.id);
    clearError(example.id);
    setSection(writes ? "body" : "params");
    setModal(null);
  }
  let responseBody = response?.body || "";
  const declaredResponseLanguage = bodyLanguage(response?.headers.find(([name]) => name.toLowerCase() === "content-type")?.[1], responseBody);
  const json = useMemo(() => {
    const body = response?.body;
    const clean = body?.replace(/^\uFEFF/, "");
    if (!clean || (declaredResponseLanguage !== "json" && !/^\s*[\[{]/.test(clean))) return undefined;
    try { return { value: parseJson(clean) }; }
    catch { return undefined; }
  }, [response?.body, declaredResponseLanguage]);
  const responseLanguage = json && declaredResponseLanguage === "plaintext" ? "json" : declaredResponseLanguage;
  const html = responseLanguage === "html" && Boolean(responseBody);
  const tableData = useMemo(() => extractJsonTable(json?.value), [json]);
  const mergedVariables = useMemo(
    () => mergeVariables(store.globalVariables, environment?.variables ?? [], store.localVariables),
    [store.globalVariables, environment?.variables, store.localVariables],
  );
  const diagnostics = useMemo(
    () => (request ? diagnoseRequest(request, mergedVariables) : []),
    [request, mergedVariables],
  );
  const checkResults = useMemo(
    () => (response && request?.checks?.length ? evaluateChecks(request.checks, response, json?.value) : []),
    [request?.checks, response, json],
  );
  const passedChecks = checkResults.filter((item) => item.passed).length;
  const responseTab =
    (selectedResponseTab === "jsonPreview" && !json) ||
    (selectedResponseTab === "table" && !tableData) ||
    (selectedResponseTab === "htmlPreview" && !html) ||
    (selectedResponseTab === "checks" && checkResults.length === 0)
      ? "body"
      : selectedResponseTab;
  const requestContentType = request?.headers.find(({ enabled, key }) => enabled && key.trim().toLowerCase() === "content-type")?.value;
  const requestLanguage = bodyLanguage(requestContentType, request?.body || "{");
  const formattedResponseBody = formatResponseBody(responseBody, responseLanguage, json);
  if (responseTab === "body") {
    responseBody = formattedResponseBody;
  }
  async function copyResponseText(text: string, wholeResponse = false) {
    try {
      await navigator.clipboard.writeText(text);
      if (wholeResponse) {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } else setNotice(t("copied"));
    } catch {
      setNotice(t("clipboardUnavailable"));
    }
  }
  const groups = [...new Set(store.requests.map((r) => r.collection))];
  return (
    <div className={`app-shell ${sidebarOpen ? "sidebar-open" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}
      onContextMenu={(event) => {
        if (modal || (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], .monaco-editor, .context-dismiss"))) return;
        openContext(event);
      }}
      style={{ "--sidebar-width": `${store.preferences.sidebarWidth ?? 258}px` } as CSSProperties}>
      <a className="skip-link" href="#request-workspace" onClick={(event) => {
        event.preventDefault();
        closeSidebar(true);
      }}>{t("skipWorkspace")}</a>
      {sidebarOpen && (
        <button
          className="sidebar-scrim"
          aria-label={t("close")}
          tabIndex={-1}
          onClick={() => closeSidebar()}
        />
      )}
      <nav className="rail" aria-label={t("workspaceNavigation")}>
        <div className="brand-mark"><img src="/rivet.svg" width="32" height="32" alt="Rivest" /></div>
        <button
          className={
            navigation === "collections" ? "rail-button active" : "rail-button"
          }
          aria-label={t("collections")}
          aria-pressed={navigation === "collections"}
          onClick={(event) => {
            setNavigation("collections");
            setSidebarCollapsed(false);
            openSidebar(event.currentTarget);
          }}
        >
          <Layers3 size={21} />
        </button>
        <button
          className={
            navigation === "history" ? "rail-button active" : "rail-button"
          }
          aria-label={t("history")}
          aria-pressed={navigation === "history"}
          onClick={(event) => {
            setNavigation("history");
            setSidebarCollapsed(false);
            openSidebar(event.currentTarget);
          }}
        >
          <Clock3 size={21} />
        </button>
        <div className="rail-spacer" />
        <button
          className="rail-button"
          aria-label={t("theme")}
          onClick={() =>
            store.configure(changeColorMode(store.theme, store.preferences, lightTheme ? "dark" : "light"))
          }
        >
          {!lightTheme ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <button
          className="rail-button"
          aria-label={t("settings")}
          onClick={() => setModal("settings")}
        >
          <Settings2 size={20} />
        </button>
        <button className="avatar" type="button" title={activeProfile?.name ?? t("profiles")}
          aria-label={activeProfile ? `${t("profiles")}: ${activeProfile.name}` : t("profiles")}
          onClick={() => setModal("profiles")}>{initials}</button>
      </nav>
      <aside className="sidebar" id="request-sidebar" ref={sidebar} aria-label={t(navigation)}>
        <div className="wordmark">
          rivest
        </div>
        <button
          type="button"
          className="workspace-label"
          onClick={() => {
            setWorkspaceDraft(store.workspaceName || t("workspace"));
            setModal("workspaceName");
          }}
          onContextMenu={(event) => openContext(event)}
        >
          <span className="workspace-icon">R</span>
          <div>
            <strong>{store.workspaceName || t("workspace")}</strong>
            <small>{t("local")}</small>
          </div>
          <ChevronDown size={14} />
        </button>
        <div className="sidebar-title">
          <span>{t(navigation)}</span>
          <button className="icon-button sidebar-collapse" aria-label={t("collapseSidebar")} title={t("collapseSidebar")}
            onClick={() => {
              setSidebarCollapsed(true);
              document.querySelector<HTMLElement>(".rail-button.active")?.focus();
            }}><PanelLeftClose size={16} /></button>
          <button
            className="icon-button"
            aria-label={t("newRequest")}
            onClick={store.add}
          >
            <Plus size={17} />
          </button>
        </div>
        <label className="search">
          <Search size={14} />
          <input
            aria-keyshortcuts="Control+K Meta+K"
            aria-label={t("search")}
            placeholder={t("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="request-tree" role="region" aria-label={t(navigation)} tabIndex={0}>
          {navigation === "collections" ? (
            groups.map((group) => {
              const requests = store.requests.filter(
                (r) =>
                  r.collection === group &&
                  `${r.name} ${r.url}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
              );
              const isCollapsed = Boolean(collapsedCollections[group]) && !search.trim();
              const isRenaming = renamingCollection?.original === group;
              return (
                requests.length > 0 && (
                  <div className="collection" key={group}>
                    {isRenaming ? (
                      <div className="collection-title collection-rename-row">
                        {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                        <FolderClosed size={15} />
                        <input
                          ref={collectionRenameInput}
                          className="collection-rename-input"
                          aria-label={t("collectionName")}
                          maxLength={64}
                          value={renamingCollection.draft}
                          onChange={(event) =>
                            setRenamingCollection({ original: group, draft: event.target.value })
                          }
                          onBlur={commitCollectionRename}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              commitCollectionRename();
                            } else if (event.key === "Escape") {
                              event.preventDefault();
                              setRenamingCollection(null);
                            }
                          }}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="collection-title"
                        aria-expanded={!isCollapsed}
                        onClick={() => toggleCollection(group)}
                        onContextMenu={(event) => openContext(event, undefined, group)}
                      >
                        {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                        <FolderClosed size={15} />
                        <span>{group}</span>
                        <small>{requests.length}</small>
                      </button>
                    )}
                    {!isCollapsed && requests.map((r) => (
                      <button
                        key={r.id}
                        className={`request-item ${r.id === store.activeId ? "selected" : ""}`}
                        aria-current={r.id === store.activeId ? "true" : undefined}
                        onContextMenu={(event) => openContext(event, r)}
                        onClick={() => {
                          store.open(r.id);
                          if (sidebarOpen) closeSidebar(true);
                        }}
                      >
                        <span
                          className={`method-label ${r.method.toLowerCase()}`}
                        >
                          {r.method}
                        </span>
                        <span>{r.name || t("untitled")}</span>
                      </button>
                    ))}
                  </div>
                )
              );
            })
          ) : (
            <>
              <button
                className="text-button history-clear"
                onClick={store.clearHistory}
              >
                <Trash2 size={13} />
                {t("clear")}
              </button>
              {store.history.length === 0 && (
                <p className="muted small">{t("emptyHistory")}</p>
              )}
              {store.history
                .filter((h) =>
                  `${h.request.name} ${h.request.url}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map((h) => (
                  <div className="history-entry" key={h.id}>
                    <button
                      className="history-item"
                      onClick={() => {
                        const existing = store.requests.find(
                          (r) => r.id === h.request.id,
                        );
                        if (existing) {
                          store.open(existing.id);
                          clearError(existing.id);
                          setResponses((r) => ({
                            ...r,
                            [existing.id]: h.response,
                          }));
                        } else {
                          const restored = {
                            ...h.request,
                            id: crypto.randomUUID(),
                          };
                          store.importRequests([restored]);
                          store.open(restored.id);
                          clearError(restored.id);
                          setResponses((r) => ({
                            ...r,
                            [restored.id]: h.response,
                          }));
                        }
                      }}
                    >
                      <span
                        className={`method-label ${h.request.method.toLowerCase()}`}
                      >
                        {h.request.method}
                      </span>
                      <span>
                        {h.request.name || h.request.url}
                        <small>
                          {new Date(h.at).toLocaleTimeString(store.language)} ·{" "}
                          {h.response.status}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-button history-delete"
                      aria-label={t("historyDelete")}
                      title={t("historyDelete")}
                      onClick={() => store.removeHistory(h.id)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
            </>
          )}
          {navigation === "collections" && store.requests.length === 0 && (
            <p className="muted small sidebar-empty">{t("emptyCollections")}</p>
          )}
          {navigation === "collections" &&
            store.requests.length > 0 &&
            !store.requests.some((r) =>
              `${r.name} ${r.url}`.toLowerCase().includes(search.toLowerCase()),
            ) && <p className="muted small">{t("noResults")}</p>}
        </div>
        <button className="new-request" onClick={store.add}>
          <Plus size={16} />
          {t("newRequest")}
        </button>
        {(!store.profilePromptDismissed || activeProfile) && <div className="sidebar-profile">
          <button className="text-button" onClick={() => setModal("profiles")}>{activeProfile?.name ?? t("profilePrompt")}</button>
          {!activeProfile && <button className="icon-button" aria-label={t("close")} onClick={store.dismissProfilePrompt}><X size={14} /></button>}
        </div>}
        <div className="sidebar-footer">
          <span className="online-dot" />
          {t("privacy")}
        </div>
      </aside>
      {(!sidebarCollapsed || sidebarOpen) && <PanelDivider sidebar columns value={store.preferences.sidebarWidth ?? 258}
        onChange={(sidebarWidth) => store.configure({ sidebarWidth })} />}
      <main id="request-workspace" tabIndex={-1} ref={workspace} inert={sidebarOpen}>
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label={t("collections")}
            aria-expanded={sidebarOpen}
            aria-controls="request-sidebar"
            onClick={(event) => openSidebar(event.currentTarget)}
          >
            <Menu size={18} />
          </button>
          <div className="breadcrumb">
            {store.workspaceName || t("workspace")}
            {request && (
              <>
                <ChevronRight size={13} />
                <input
                  className="breadcrumb-collection"
                  aria-label={t("collectionName")}
                  value={request.collection}
                  onChange={(e) => update({ collection: e.target.value })}
                />
              </>
            )}
          </div>
          <div className="topbar-actions">
            <button
              className="environment-button"
              title={t("environment")}
              onClick={() => setModal("environment")}
            >
              <EnvironmentIcon environment={environment ?? {}} />
              <span>{environment?.name || t("noEnvironment")}</span>
              <ChevronDown size={13} />
            </button>
            <span className="divider" />
            <button
              className="icon-button"
              title={t("import")}
              aria-label={t("import")}
              onClick={() => setModal("transfer")}
            >
              <ArrowDownToLine size={16} />
            </button>
            <button
              className="icon-button"
              title={t("export")}
              aria-label={t("export")}
              onClick={() => setModal("transfer")}
            >
              <ArrowUpFromLine size={16} />
            </button>
          </div>
        </header>
        <div className="tabs">
          <div className="tab-strip" ref={tabStrip} onWheel={(event) => {
            if (!event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
              const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? event.currentTarget.clientWidth : 1;
              event.currentTarget.scrollLeft += event.deltaY * scale;
            }
          }}>
          {store.openIds.map((id) => {
            const r = store.requests.find((x) => x.id === id);
            return (
              r && (
                <div
                  className={`request-tab ${id === store.activeId ? "active" : ""}`}
                  key={id}
                >
                  <button
                    onClick={() => {
                      store.open(id);
                    }}
                  >
                    <span className={`method-label ${r.method.toLowerCase()}`}>
                      {r.method}
                    </span>
                    <span className="tab-label" title={r.name || t("untitled")}>{r.name || t("untitled")}</span>
                  </button>
                  <button
                    className="tab-close"
                    aria-label={t("close")}
                    onClick={() => store.close(id)}
                  >
                    <X size={13} />
                  </button>
                </div>
              )
            );
          })}
          </div>
          <button
            className="icon-button tab-plus"
            aria-label={t("newRequest")}
            onClick={store.add}
          >
            <Plus size={17} />
          </button>
        </div>
        {request ? (
          <div className={`workspace layout-${columns ? "columns" : "stacked"}`}
            data-expanded={expandedPanel ?? undefined}
            style={{ "--request-share": `${store.preferences.requestShare}%` } as CSSProperties}>
            <section className="request-panel" id="request-panel" aria-label={t("httpRequest")}>
              <div className="request-heading">
                <div>
                  <span className="eyebrow">{t("httpRequest")}</span>
                  <input
                    className="request-name"
                    aria-label={t("name")}
                    placeholder={t("untitled")}
                    value={request.name}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </div>
                <button className="icon-button" aria-pressed={expandedPanel === "request"}
                  aria-label={t(expandedPanel === "request" ? "restorePanels" : "expandRequest")}
                  title={t(expandedPanel === "request" ? "restorePanels" : "expandRequest")}
                  onClick={() => setExpandedPanel(expandedPanel === "request" ? null : "request")}>
                  {expandedPanel === "request" ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button className="icon-button batch-open" type="button" aria-label={t("batchTitle")} title={t("batchTitle")} disabled={!!pending} onClick={() => setModal("batch")}><Layers3 size={17} /></button>
                <button
                  className="icon-button"
                  aria-label={t("requestPreview")}
                  title={t("requestPreview")}
                  onClick={() => setModal("requestPreview")}
                >
                  <Code2 size={17} />
                </button>
                <button
                  className="icon-button"
                  aria-label={t("delete")}
                  onClick={() => {
                    clearResponse(request.id);
                    clearError(request.id);
                    store.remove(request.id);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="url-bar">
                <select
                  aria-label="HTTP method"
                  className={`method-select ${request.method.toLowerCase()}`}
                  value={request.method}
                  onChange={(e) =>
                    update({ method: e.target.value as Request["method"] })
                  }
                >
                  {methods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <input
                  aria-label="URL"
                  placeholder="https://api.example.com/v1/resource"
                  value={request.url}
                  onChange={(e) => update({ url: e.target.value })}
                  spellCheck={false}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void send();
                  }}
                />
                <button
                  className="send-button"
                  aria-keyshortcuts={pending ? undefined : "Control+Enter Meta+Enter"}
                  disabled={!!pending && pending !== request.id}
                  onClick={() =>
                    pending ? controller.current?.abort() : void send()
                  }
                >
                  {pending === request.id ? (
                    <>
                      <LoaderCircle size={15} className="spin" />
                      {t("cancel")}
                    </>
                  ) : (
                    <>
                      {t("send")}
                      <ArrowUpRight size={17} />
                    </>
                  )}
                </button>
              </div>
              {diagnostics.length > 0 && (
                <div className="request-diagnostics" role="note">
                  {diagnostics.map((item) => (
                    <div key={item.id} className={`diagnostic-chip ${item.severity}`}>
                      <AlertTriangle size={13} aria-hidden="true" />
                      <span>{t(`diag_${item.code}`, { detail: item.detail })}</span>
                      {item.action === "add-json-content-type" && (
                        <button
                          type="button"
                          className="text-button diagnostic-fix"
                          onClick={() => update({ headers: [...request.headers, pair("Content-Type", "application/json")] })}
                        >
                          {t("diagAddJsonHeader")}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="section-tabs">
                {(["params", "headers", "body", "auth", "tls", "checks"] as const).map((s) => (
                  <button
                    className={section === s ? "active" : ""}
                    aria-pressed={section === s}
                    key={s}
                    onClick={() => setSection(s)}
                  >
                    {t(s)}
                    {(s === "params" || s === "headers") && (
                      <span>
                        {request[s].filter((p) => p.enabled && p.key).length}
                      </span>
                    )}
                    {s === "checks" && (request.checks?.filter((c) => c.enabled).length ?? 0) > 0 && (
                      <span>
                        {request.checks!.filter((c) => c.enabled).length}
                      </span>
                    )}
                    {s === "auth" && request.auth !== "none" && (
                      <span className="auth-dot" />
                    )}
                  </button>
                ))}
                <div className="section-spacer" />
                <span className="autosaved">
                  <Check size={12} />
                  {t("saved")}
                </span>
              </div>
              <div className="request-content">
                {(section === "params" || section === "headers") && (
                  <PairEditor
                    rows={request[section]}
                    onChange={(rows) => update({ [section]: rows })}
                  />
                )}{" "}
                {section === "body" && (
                  <div className="body-editor">
                    <div className="editor-toolbar">
                      <span>
                        {requestLanguage === "plaintext" ? t("plainText") : requestLanguage.toUpperCase()} <Braces size={13} />
                      </span>
                      <div className="body-editor-actions">
                        {requestLanguage === "json" && <button
                          className="text-button"
                          onClick={() => {
                            try {
                              update({
                                body: JSON.stringify(
                                  JSON.parse(request.body),
                                  null,
                                  2,
                                ),
                              });
                            } catch {
                              setNotice(t("invalidJson"));
                            }
                          }}
                        >
                          {t("format")}
                        </button>}
                        <button type="button" className="icon-button"
                          aria-label={t(expandedPanel === "request" ? "restoreBody" : "expandBody")}
                          title={t(expandedPanel === "request" ? "restoreBody" : "expandBody")}
                          onClick={() => setExpandedPanel(expandedPanel === "request" ? null : "request")}>
                          {expandedPanel === "request" ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                        </button>
                      </div>
                    </div>
                    <Suspense fallback={<EditorSkeleton />}>
                      <CodeEditor
                        label={t("requestBodyEditor")}
                        language={requestLanguage}
                        value={request.body}
                        onChange={(body) => update({ body })}
                      />
                    </Suspense>
                  </div>
                )}
                {section === "tls" && (
                  <TlsEditor key={request.id} value={request.caCertificatePem ?? ""} onChange={(caCertificatePem) => update({ caCertificatePem })} />
                )}
                {section === "checks" && (
                  <ChecksEditor checks={request.checks ?? []} onChange={(checks) => update({ checks })} />
                )}
                {section === "auth" && (
                  <div className="auth-panel">
                    <label>
                      {t("auth")}
                      <select
                        value={request.auth}
                        onChange={(e) =>
                          update({ auth: e.target.value as Request["auth"] })
                        }
                      >
                        <option value="none">{t("none")}</option>
                        <option value="bearer">Bearer token</option>
                        <option value="basic">Basic auth</option>
                      </select>
                    </label>
                    {request.auth === "bearer" && (
                      <label>
                        {t("token")}
                        <input
                          type="password"
                          value={request.token}
                          onChange={(e) => update({ token: e.target.value })}
                        />
                      </label>
                    )}
                    {request.auth === "basic" && (
                      <>
                        <label>
                          {t("username")}
                          <input
                            value={request.username}
                            onChange={(e) =>
                              update({ username: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          {t("password")}
                          <input
                            type="password"
                            value={request.password}
                            onChange={(e) =>
                              update({ password: e.target.value })
                            }
                          />
                        </label>
                      </>
                    )}
                    <p className="muted small">{t("authHint")}</p>
                  </div>
                )}
              </div>
            </section>
            {!expandedPanel && <PanelDivider columns={columns} value={store.preferences.requestShare}
              onChange={(requestShare) => store.configure({ requestShare })} />}
            <section className="response-panel" aria-label={t("response")}>
              <div className="response-heading">
                <div>
                  <span className="response-label">{t("response")}</span>
                  {response && pending !== request.id && (
                    <>
                      <span
                        className={`status-badge ${response.status >= 400 ? "failure" : ""}`}
                      >
                        {response.status} {response.statusText}
                      </span>
                      <span className="response-stat">
                        <Clock3 size={12} />
                        {response.durationMs} ms
                      </span>
                      <span className="response-stat">
                        {(response.size / 1024).toFixed(2)} KB
                      </span>
                      {checkResults.length > 0 && (
                        <button
                          type="button"
                          className={`check-pill ${passedChecks === checkResults.length ? "ok" : "fail"}`}
                          onClick={() => setResponseTab("checks")}
                        >
                          {passedChecks === checkResults.length ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {t("checksSummary", { passed: passedChecks, total: checkResults.length })}
                        </button>
                      )}
                    </>
                  )}
                </div>
                <div>
                  {(response || error) && pending !== request.id && (
                    <button
                      className="icon-button"
                      aria-label={t("clearResponse")}
                      onClick={() => {
                        clearResponse(request.id);
                        clearError(request.id);
                      }}
                    >
                      <X size={15} />
                    </button>
                  )}
                  <button className="icon-button" aria-pressed={expandedPanel === "response"}
                    aria-label={t(expandedPanel === "response" ? "restorePanels" : "expandResponse")}
                    title={t(expandedPanel === "response" ? "restorePanels" : "expandResponse")}
                    onClick={() => setExpandedPanel(expandedPanel === "response" ? null : "response")}>
                    {expandedPanel === "response" ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  </button>
                </div>
              </div>
              {pending === request.id ? (
                <div className="response-loading">
                  <h2 role="status">{t("sending")}</h2>
                  <EditorSkeleton />
                  <button
                    className="text-button"
                    onClick={() => controller.current?.abort()}
                  >
                    {t("cancel")}
                  </button>
                </div>
              ) : error ? (
                <div role="alert" className="response-error-state">
                  <div className="response-error-icon" aria-hidden="true">
                    <AlertTriangle size={26} />
                  </div>
                  <h2>{t("error")}</h2>
                  <p>{error}</p>
                  <div className="response-error-actions">
                    <button
                      type="button"
                      className="text-button action-button"
                      onClick={() => void send()}
                    >
                      <RefreshCw size={14} />
                      {t("retry")}
                    </button>
                    <button
                      type="button"
                      className="text-button action-button"
                      onClick={() => clearError(request.id)}
                    >
                      <X size={14} />
                      {t("dismiss")}
                    </button>
                  </div>
                </div>
              ) : response ? (
                <>
                  <div className="response-toolbar">
                    <div className="segmented">
                      {(["body", "jsonPreview", "table", "htmlPreview", "headers", "checks"] as const)
                        .filter(
                          (s) =>
                            (s !== "jsonPreview" || json) &&
                            (s !== "table" || tableData) &&
                            (s !== "htmlPreview" || html) &&
                            (s !== "checks" || checkResults.length > 0),
                        )
                        .map((s) => (
                          <button
                            className={responseTab === s ? "active" : ""}
                            aria-pressed={responseTab === s}
                            key={s}
                            onClick={() => setResponseTab(s)}
                          >
                            {t(s === "headers" ? "responseHeaders" : s === "table" ? "tablePreview" : s)}
                          </button>
                        ))}
                    </div>
                    <button
                      className="text-button"
                      onClick={() => void copyResponseText(formattedResponseBody || response.body, true)}
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />}{" "}
                      {t(copied ? "copied" : "copy")}
                    </button>
                  </div>
                  <ResponseCompare
                    key={request.id}
                    response={response}
                    baseline={baselines[request.id] ?? null}
                    setBaseline={(value) =>
                      setBaselines((previous) => {
                        const next = { ...previous };
                        if (value) next[request.id] = value;
                        else delete next[request.id];
                        return next;
                      })
                    }
                  />
                  <div className="response-content">
                    {responseTab === "headers" ? (
                      <div className="response-headers">
                        {response.headers.map(([k, v], i) => (
                          <div key={`${k}-${i}`}>
                            <strong>{k}</strong>
                            <span>{v}</span>
                          </div>
                        ))}
                      </div>
                    ) : responseTab === "jsonPreview" && json ? (
                      <JsonPreview key={request.id} value={json.value} onCopy={(text) => void copyResponseText(text)}
                        onMap={(value, path, key) => {
                          setMapping({ value, path, name: (key ?? "response").replace(/[^\w-]/g, "_"), invalid: false });
                          setModal("map");
                        }} />
                    ) : responseTab === "table" && tableData ? (
                      <JsonTable key={request.id} data={tableData} onCopy={(text) => void copyResponseText(text)} />
                    ) : responseTab === "checks" && checkResults.length > 0 ? (
                      <ul className="check-results-list">
                        {checkResults.map((item) => (
                          <li key={item.check.id} className={item.passed ? "ok" : "fail"}>
                            {item.passed ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                            <div>
                              <strong>
                                {t(`checkKind_${item.check.kind}`)}
                                {item.check.target ? ` · ${item.check.target}` : ""}
                                {item.check.expected ? ` (${item.check.expected})` : ""}
                              </strong>
                              <small>
                                {t(item.passed ? "checkPassed" : "checkFailed")} · {t("checkActual")}: {item.actual}
                              </small>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : responseTab === "htmlPreview" ? (
                      <HtmlPreview value={responseBody} />
                    ) : responseBody ? (
                      <Suspense fallback={<EditorSkeleton />}>
                        <CodeEditor
                          label={t("responseBodyEditor")}
                          readOnly
                          value={responseBody}
                          language={responseLanguage}
                        />
                      </Suspense>
                    ) : (
                      <p className="muted">{t("noBody")}</p>
                    )}
                  </div>
                </>
              ) : (
                <div className="empty-state">
                  <div className="orbit">
                    <span />
                    <div className="empty-icon">
                      <Send size={27} />
                    </div>
                  </div>
                  <h2>{t("emptyTitle")}</h2>
                  <p>{t("emptyText")}</p>
                  <span className="keyboard-hint">
                    <kbd>Ctrl</kbd>
                    <span>+</span>
                    <kbd>↵</kbd>
                  </span>
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="empty-state workspace-empty-state">
            <div className="empty-icon">
              <Layers3 size={30} />
            </div>
            <h2>{t("noRequest")}</h2>
            <p>{t("emptyWorkspaceHint")}</p>
            <div className="empty-state-actions">
              <button className="send-button" onClick={store.add}>
                <Plus size={15} />
                {t("newRequest")}
              </button>
              <button
                type="button"
                className="text-button action-button"
                onClick={() => setModal("transfer")}
              >
                <ArrowDownToLine size={15} />
                {t("import")}
              </button>
            </div>
          </div>
        )}
        <footer className="statusbar">
          <div className="status-details">
            <span><Circle size={7} fill="currentColor" />{pending ? t("sending") : t("ready")}</span>
            <span className="status-engine">{isTauri() ? t("desktop") : t("browser")}</span>
            <span>v{appVersion}</span>
          </div>
          <div className="status-attribution">
            <span>© {new Date().getFullYear()} · {t("developedBy")} Roberto Gallardo</span>
            <button type="button" className="text-button status-website" onClick={() => openPage("website")}>robertogallardo.dev</button>
          </div>
          <button className="text-button workspace-help" onClick={() => setModal("help")} aria-keyshortcuts="F1">
            <CircleHelp size={14} aria-hidden="true" />{t("helpTitle")}
          </button>
        </footer>
      </main>
      <Dialog.Root
        open={!!modal}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content className={`modal ${modal === "settings" || modal === "profiles" || modal === "batch" ? "settings-dialog" : ""} ${modal === "settings" ? "preferences-dialog" : ""} ${modal === "environment" ? "environment-dialog" : ""} ${modal === "profiles" ? "profiles-dialog" : ""} ${modal === "profiles" && onboarding ? "onboarding-dialog" : ""} ${modal === "workspaceName" || modal === "map" ? "compact-dialog" : ""}`}
            onOpenAutoFocus={(event) => {
              modalOpener.current = document.activeElement as HTMLElement | null;
              if (modal === "workspaceName") {
                const input = document.querySelector<HTMLInputElement>(".workspace-name-input");
                if (input) { event.preventDefault(); input.focus(); input.select(); }
                return;
              }
              if (modal === "map") {
                const input = document.querySelector<HTMLInputElement>(".map-name-input");
                if (input) { event.preventDefault(); input.focus(); input.select(); }
                return;
              }
              if (modal === "profiles" && !activeProfile) {
                const input = document.querySelector<HTMLInputElement>(".profile-panel form input");
                if (input) { event.preventDefault(); input.focus(); }
              }
            }}
            onCloseAutoFocus={(event) => {
              if (!modalOpener.current?.isConnected) return;
              event.preventDefault();
              modalOpener.current.focus();
            }}>
            <div className="modal-heading">
              <Dialog.Title>
                {t(
                  modal === "batch" ? "batchTitle" : modal === "environment"
                    ? "variables"
                    : modal === "requestPreview"
                      ? "requestPreview"
                      : modal === "transfer"
                        ? "transfer"
                        : modal === "help" ? "helpTitle" : modal === "profiles" ? (onboarding ? "profilePrompt" : "profiles") : modal === "map" ? "mapTitle" : modal === "workspaceName" ? "renameWorkspace" : "settings",
                )}
              </Dialog.Title>
              <Dialog.Close className="icon-button" aria-label={t("close")}>
                <X size={18} />
              </Dialog.Close>
            </div>
            {modal !== "settings" && modalDescription}
            {modal === "batch" && request ? (
              <BatchPanel request={request} variables={mergedVariables} timeoutMs={store.preferences.timeoutMs} onInspect={(result) => { clearError(request.id); setResponses((previous) => ({ ...previous, [request.id]: result })); setResponseTab("body"); closeModal(); }} />
            ) : modal === "workspaceName" ? (
              <form className="dialog-form" onSubmit={(event) => {
                event.preventDefault();
                store.setWorkspaceName(workspaceDraft.trim());
                closeModal();
              }}>
                <label className="dialog-field">
                  <span>{t("workspaceName")}</span>
                  <input
                    className="workspace-name-input"
                    value={workspaceDraft}
                    maxLength={64}
                    onChange={(event) => setWorkspaceDraft(event.target.value)}
                  />
                </label>
                <div className="dialog-form-actions">
                  <Dialog.Close type="button" className="text-button action-button">{t("cancel")}</Dialog.Close>
                  <button className="text-button action-button action-primary" type="submit">
                    <Check size={15} />
                    {t("done")}
                  </button>
                </div>
              </form>
            ) : modal === "settings" ? (
              <div className="modal-body">
                {modalDescription}
                <Preferences />
                <section className="settings-updates" ref={updatesSection}>
                  <h3>{t("updates")} <small>v{appVersion}</small></h3>
                  <label><input type="checkbox" checked={autoCheck} onChange={(event) => store.configure({ autoCheckUpdates: event.target.checked })} />{t("autoCheckUpdates")}</label>
                  <div className="update-actions">
                    <button type="button" className="text-button action-button" disabled={releaseStatus.status === "checking" || installingUpdate} onClick={() => void checkForUpdates()}>
                      <RefreshCw size={15} className={releaseStatus.status === "checking" ? "spin" : undefined} />
                      {t(releaseStatus.status === "checking" ? "checkingUpdate" : "checkUpdates")}
                    </button>
                    {releaseStatus.status === "available" && updaterCaps.canSelfUpdate && (
                      <button type="button" className="text-button action-button action-primary" disabled={installingUpdate} onClick={() => void startSelfUpdate()}>
                        {installingUpdate ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
                        {t("updateNow")}
                      </button>
                    )}
                    {releaseStatus.status === "available" && (
                      <button type="button" className="text-button action-button" disabled={installingUpdate} onClick={() => openPage("releases")}>
                        <ExternalLink size={15} />
                        {t("viewRelease")}
                      </button>
                    )}
                  </div>
                  {releaseStatus.status !== "idle" && releaseStatus.status !== "checking" && (
                    <div
                      role="status"
                      className={`update-status-banner ${releaseStatus.status}`}
                    >
                      {releaseStatus.status === "failed" ? (
                        <AlertTriangle size={15} aria-hidden="true" />
                      ) : releaseStatus.status === "available" ? (
                        <Download size={15} aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={15} aria-hidden="true" />
                      )}
                      <div>
                        <span>
                          {t(
                            releaseStatus.status === "failed"
                              ? "updatesFailed"
                              : releaseStatus.status === "available"
                                ? "updateAvailable"
                                : "updatesCurrent",
                            { version: releaseStatus.version },
                          )}
                        </span>
                        {releaseStatus.status === "failed" && releaseStatus.reason && (
                          <small className="update-status-detail">{releaseStatus.reason}</small>
                        )}
                      </div>
                    </div>
                  )}
                  {releaseStatus.status === "available" && updaterCaps.distribution === "msix" && (
                    <p className="muted small">{t("updateStoreManaged")}</p>
                  )}
                  {updateProgress && (
                    <div className="update-progress" role="status" aria-live="polite">
                      <span>{formatUpdateProgress(updateProgress)}</span>
                      <div className="update-progress-track">
                        <div
                          className={`update-progress-bar ${!updateProgress.totalBytes && updateProgress.phase === "downloading" ? "indeterminate" : ""}`}
                          style={
                            updateProgress.phase !== "downloading"
                              ? { width: "100%" }
                              : updateProgress.totalBytes
                                ? { width: `${Math.min(100, Math.round((updateProgress.downloadedBytes / updateProgress.totalBytes) * 100))}%` }
                                : undefined
                          }
                        />
                      </div>
                    </div>
                  )}
                  {updateError && (
                    <p role="alert" className="error-banner profile-error">
                      {t("updateInstallFailed", { reason: updateError })}
                    </p>
                  )}
                </section>
                <footer className="about-rivet">
                  <span>&copy; {new Date().getFullYear()} {t("developedBy")} Roberto Gallardo</span>
                  <div className="profile-actions">
                    <button type="button" className="text-button action-button" onClick={() => openPage("website")}><ExternalLink size={15} />robertogallardo.dev</button>
                    <button type="button" className="text-button action-button" onClick={() => openPage("issues")}><Github size={15} />{t("reportIssue")}</button>
                  </div>
                </footer>
                <div className="preferences-footer">
                  <span className="muted" role="status"><Check size={15} />{t("preferencesAutosaved")}</span>
                  <Dialog.Close className="text-button action-button action-primary"><Check size={15} />{t("done")}</Dialog.Close>
                </div>
              </div>
            ) : modal === "map" ? (
              <form className="dialog-form" onSubmit={(event) => {
                event.preventDefault();
                const name = mapping.name.trim();
                if (!/^[\w-]+$/.test(name) || store.localVariables.some((entry) => entry.key === name)) {
                  setMapping({ ...mapping, invalid: true });
                  return;
                }
                store.setLocals([...store.localVariables, pair(name, mapping.value)]);
                setModal(null);
                setNotice(t("mapSaved", { name }));
              }}>
                <label className="dialog-field">
                  <span>{t("mapName")}</span>
                  <input
                    className="map-name-input"
                    value={mapping.name}
                    aria-invalid={mapping.invalid}
                    onChange={(event) => setMapping({ ...mapping, name: event.target.value, invalid: false })}
                  />
                </label>
                {mapping.invalid && <p role="alert" className="error-banner profile-error">{t("mapInvalid")}</p>}
                <div className="dialog-form-actions">
                  <Dialog.Close type="button" className="text-button action-button">{t("cancel")}</Dialog.Close>
                  <button type="submit" className="text-button action-button action-primary">
                    <Check size={15} />
                    {t("mapSave")}
                  </button>
                </div>
              </form>
            ) : modal === "profiles" ? (
              <ProfilePanel onboarding={onboarding} onFinish={closeModal} />
            ) : modal === "environment" ? (
              <EnvironmentManager
                onClose={closeModal}
                onSaved={() => {
                  closeModal();
                  setNotice(t("environmentSaved"));
                }}
              />
            ) : modal === "requestPreview" ? (
              <RequestPreview />
            ) : modal === "help" ? (
              <div className="workspace-guide">
                <h3>{t("helpExamples")}</h3>
                <p>{t("helpSteps")}</p>
                <div className="example-actions">
                  <button className="text-button" onClick={() => openExample("GET")}>{t("helpExampleGet")}</button>
                  <button className="text-button" onClick={() => openExample("POST")}>{t("helpExamplePost")}</button>
                  <button className="text-button" onClick={() => openExample("PATCH")}>{t("helpExamplePatch")}</button>
                  <button className="text-button" onClick={() => openExample("QUERY")}>{t("helpExampleQuery")}</button>
                </div>
                <button className="text-button action-button" type="button" onClick={() => setModal("batch")} disabled={!request}>{t("batchTitle")}</button>
                <h3>{t("helpShortcuts")}</h3>
                <dl>
                  <div><dt><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd></dt><dd>{t("helpSend")}</dd></div>
                  <div><dt><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>K</kbd></dt><dd>{t("helpSearch")}</dd></div>
                  <div><dt><kbd>F1</kbd></dt><dd>{t("helpTitle")}</dd></div>
                  <div><dt><kbd>Esc</kbd></dt><dd>{t("helpEscape")}</dd></div>
                </dl>
              </div>
            ) : (
              <TransferPanel />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {context && <div className="context-dismiss" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setContext(null);
      }}>
        <div className="context-commands" role="group" aria-label={t("contextCommands")} ref={contextMenu}
          style={{ left: `clamp(0px, ${context.x}px, calc(100vw - min(15rem, 94vw)))`, top: Math.max(0, context.y) }} onKeyDown={(event) => {
            if (event.key === "Escape") { event.preventDefault(); setContext(null); contextOpener.current?.focus(); }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
              const step = event.key === "ArrowDown" ? 1 : -1;
              buttons[(buttons.indexOf(document.activeElement as HTMLButtonElement) + step + buttons.length) % buttons.length]?.focus();
              event.preventDefault();
            }
          }}>
          {context.collection ? (
            <>
              <button className="text-button" onClick={() => {
                const target = context.collection!;
                setContext(null);
                setRenamingCollection({ original: target, draft: target });
              }}><Code2 size={15} />{t("renameCollection")}</button>
              <button className="text-button" onClick={() => {
                const target = context.collection!;
                setContext(null);
                setCollapsedCollections((prev) => ({ ...prev, [target]: false }));
                store.addInCollection(target);
                if (sidebarOpen) closeSidebar(true);
              }}><Plus size={15} />{t("newRequestInCollection")}</button>
              <button className="text-button" onClick={() => {
                const target = context.collection!;
                setContext(null);
                toggleCollection(target);
              }}>{collapsedCollections[context.collection] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}{t(collapsedCollections[context.collection] ? "expandCollection" : "collapseCollection")}</button>
            </>
          ) : (
            <>
              <button className="text-button" onClick={() => {
                const request = context.request;
                setContext(null);
                if (request) {
                  store.open(request.id);
                  if (sidebarOpen) closeSidebar();
                  requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".request-name")?.select());
                } else { setWorkspaceDraft(store.workspaceName || t("workspace")); setModal("workspaceName"); }
              }}><Code2 size={15} />{t(context.request ? "editRequest" : "renameWorkspace")}</button>
              <button className="text-button" onClick={() => {
                const request = context.request;
                setContext(null);
                if (!request) { store.add(); return; }
                const copy = { ...structuredClone(request), id: crypto.randomUUID(), name: `${request.name} (${t("copy")})` };
                store.importRequests([copy]);
                store.open(copy.id);
                if (sidebarOpen) closeSidebar(true);
              }}>{context.request ? <Copy size={15} /> : <Plus size={15} />}{t(context.request ? "duplicateRequest" : "newRequest")}</button>
            </>
          )}
        </div>
      </div>}
      {notice && (
        <div className="toast">
          <div role="status"><CircleHelp size={15} aria-hidden="true" />{notice}</div>
          <button type="button" className="icon-button" aria-label={t("close")} onClick={() => setNotice("")}><X size={14} /></button>
        </div>
      )}
      {!modal && releaseStatus.status === "available" && dismissedUpdate !== releaseStatus.version && (
        <div className="toast update-toast">
          <div role="status">
            {installingUpdate ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}
            {updateProgress
              ? formatUpdateProgress(updateProgress)
              : t("updateAvailable", { version: releaseStatus.version })}
          </div>
          {updaterCaps.canSelfUpdate ? (
            <button type="button" className="text-button action-button action-primary" disabled={installingUpdate} onClick={() => void startSelfUpdate()}>
              {t("updateNow")}
            </button>
          ) : (
            <button type="button" className="text-button" onClick={() => openPage("releases")}>{t("viewRelease")}</button>
          )}
          <button type="button" className="icon-button" aria-label={t("close")} disabled={installingUpdate} onClick={() => setDismissedUpdate(releaseStatus.version)}><X size={14} /></button>
        </div>
      )}
    </div>
  );
}

import { systemLanguage } from "./i18n";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultPreferences, type Language, type Preferences, type Profile, type Theme } from "./profile";
export { isLightTheme, themes, type Theme } from "./profile";
import { persistHistory } from "./history-storage";
import {
  type Request,
  type Environment,
  type HistoryItem,
  type Pair,
  newRequest,
  pair,
} from "./models";
const example = (
  name: string,
  url: string,
  method: Request["method"] = "GET",
): Request => ({
  ...newRequest(),
  name,
  url,
  method,
  collection: "Getting started",
});
const initial = [
  example("Get a post", "{{base_url}}/posts/1"),
  example("Browse users", "{{base_url}}/users"),
  {
    ...example("Create a post", "{{base_url}}/posts", "POST"),
    headers: [pair("Content-Type", "application/json")],
    body: '{\n  "title": "Hello from Rivest",\n  "body": "A little less friction.",\n  "userId": 1\n}',
  },
];
const systemTheme = (): Theme => window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

type State = {
  workspaceName: string;
  setWorkspaceName: (value: string) => void;
  requests: Request[];
  activeId: string;
  openIds: string[];
  environments: Environment[];
  environmentId: string;
  history: HistoryItem[];
  theme: Theme;
  language: Language;
  globalVariables: Pair[];
  localVariables: Pair[];
  preferences: Preferences;
  profiles: Profile[];
  activeProfileId: string | null;
  profilePromptDismissed: boolean;
  addProfile: (name: string, configuration?: Omit<Profile, "id" | "name">) => void;
  switchProfile: (id: string) => void;
  renameProfile: (name: string) => void;
  removeProfile: (id: string) => void;
  dismissProfilePrompt: () => void;
  configure: (patch: Partial<State["preferences"]>) => void;
  setGlobals: (variables: Pair[]) => void;
  setLocals: (variables: Pair[]) => void;
  addEnvironment: () => void;
  removeEnvironment: (id: string) => void;
  importEnvironments: (environments: Environment[]) => void;
  update: (id: string, patch: Partial<Request>) => void;
  add: () => void;
  addInCollection: (collection: string) => void;
  renameCollection: (from: string, to: string) => void;
  open: (id: string) => void;
  close: (id: string) => void;
  remove: (id: string) => void;
  setTheme: (theme: State["theme"]) => void;
  setLanguage: (language: State["language"]) => void;
  setEnvironment: (id: string) => void;
  saveEnvironment: (environment: Environment) => void;
  record: (item: HistoryItem) => void;
  removeHistory: (id: string) => void;
  clearHistory: () => void;
  importRequests: (requests: Request[]) => void;
};

function savedProfiles(s: State) {
  return s.profiles.map((profile) => profile.id === s.activeProfileId
    ? { ...profile, theme: s.theme, language: s.language, preferences: s.preferences }
    : profile);
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      workspaceName: "",
      setWorkspaceName: (workspaceName) => set({ workspaceName }),
      requests: initial,
      activeId: initial[0].id,
      openIds: [initial[0].id],
      environments: [
        {
          id: "local",
          name: "Demo",
          variables: [pair("base_url", "https://jsonplaceholder.typicode.com")],
        },
        ...["Local", "Development", "Staging", "Production"].map((name) => ({
          id: crypto.randomUUID(),
          name,
          variables: [
            pair(
              "base_url",
              name === "Local"
                ? "http://localhost:3000"
                : "https://api.example.com",
            ),
          ],
        })),
      ],
      environmentId: "local",
      globalVariables: [],
      localVariables: [],
      preferences: defaultPreferences,
      profiles: [],
      activeProfileId: null,
      profilePromptDismissed: false,
      dismissProfilePrompt: () => set({ profilePromptDismissed: true }),
      addProfile: (name, configuration) => set((s) => {
        const settings = configuration ?? (s.activeProfileId
          ? { theme: systemTheme(), language: s.language, preferences: defaultPreferences }
          : { theme: s.theme, language: s.language, preferences: s.preferences });
        const profile = { id: crypto.randomUUID(), name, ...settings };
        return { ...settings, profiles: [...savedProfiles(s), profile], activeProfileId: profile.id };
      }),
      switchProfile: (id) => set((s) => {
        if (id === s.activeProfileId) return s;
        const profile = s.profiles.find((entry) => entry.id === id);
        if (!profile) return s;
        const { theme, language, preferences } = profile;
        return {
          activeProfileId: id,
          theme,
          language,
          preferences: { ...defaultPreferences, ...preferences },
          profiles: savedProfiles(s),
        };
      }),
      renameProfile: (name) => set((s) => ({
        profiles: s.profiles.map((profile) => profile.id === s.activeProfileId ? { ...profile, name } : profile),
      })),
      removeProfile: (id) => set((s) => {
        const remaining = savedProfiles(s).filter((profile) => profile.id !== id);
        if (s.activeProfileId !== id) return { profiles: remaining };
        const fallback = remaining[0];
        if (!fallback) return { profiles: [], activeProfileId: null };
        return {
          profiles: remaining,
          activeProfileId: fallback.id,
          theme: fallback.theme,
          language: fallback.language,
          preferences: { ...defaultPreferences, ...fallback.preferences },
        };
      }),
      configure: (patch) =>
        set((s) => ({ preferences: { ...s.preferences, ...patch } })),
      setGlobals: (globalVariables) => set({ globalVariables }),
      setLocals: (localVariables) => set({ localVariables }),
      addEnvironment: () =>
        set((s) => {
          const e = {
            id: crypto.randomUUID(),
            name: "Environment " + (s.environments.length + 1),
            variables: [pair()],
          };
          return { environments: [...s.environments, e], environmentId: e.id };
        }),
      removeEnvironment: (id) =>
        set((s) =>
          s.environments.length < 2
            ? {}
            : {
                environments: s.environments.filter((e) => e.id !== id),
                environmentId:
                  s.environmentId === id
                    ? s.environments.find((e) => e.id !== id)!.id
                    : s.environmentId,
              },
        ),
      importEnvironments: (environments) =>
        set((s) => ({ environments: [...s.environments, ...environments] })),
      history: [],
      theme: systemTheme(),
      language: systemLanguage(),
      update: (id, patch) =>
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === id ? { ...r, ...patch } : r,
          ),
        })),
      add: () =>
        set((s) => {
          const r = newRequest();
          return {
            requests: [...s.requests, r],
            activeId: r.id,
            openIds: [...s.openIds, r.id],
          };
        }),
      addInCollection: (collection) =>
        set((s) => {
          const base = newRequest();
          const r = collection.trim() ? { ...base, collection: collection.trim() } : base;
          return {
            requests: [...s.requests, r],
            activeId: r.id,
            openIds: [...s.openIds, r.id],
          };
        }),
      renameCollection: (from, to) =>
        set((s) => {
          const nextName = to.trim();
          if (!nextName || nextName === from) return s;
          return {
            requests: s.requests.map((r) =>
              r.collection === from ? { ...r, collection: nextName } : r,
            ),
          };
        }),
      open: (id) =>
        set((s) => ({
          activeId: id,
          openIds: s.openIds.includes(id) ? s.openIds : [...s.openIds, id],
        })),
      close: (id) =>
        set((s) => {
          const openIds = s.openIds.filter((i) => i !== id);
          return {
            openIds,
            activeId: s.activeId === id ? openIds.at(-1) || "" : s.activeId,
          };
        }),
      remove: (id) =>
        set((s) => {
          const openIds = s.openIds.filter((i) => i !== id);
          return {
            requests: s.requests.filter((r) => r.id !== id),
            openIds,
            activeId: s.activeId === id ? openIds.at(-1) || "" : s.activeId,
          };
        }),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setEnvironment: (environmentId) => set({ environmentId }),
      saveEnvironment: (environment) =>
        set((s) => ({
          environments: s.environments.map((e) =>
            e.id === environment.id ? environment : e,
          ),
        })),
      record: (item) =>
        set((s) => ({ history: [item, ...s.history].slice(0, 100) })),
      removeHistory: (id) =>
        set((s) => ({ history: s.history.filter((entry) => entry.id !== id) })),
      clearHistory: () => set({ history: [] }),
      importRequests: (requests) =>
        set((s) => ({ requests: [...s.requests, ...requests] })),
    }),
    {
      name: "rivet-workspace-v1",
      merge: (persisted, current) => {
        const saved = persisted as (Partial<Omit<State, "preferences">> & {
          preferences?: Partial<State["preferences"]> & { uiFontSize?: number };
        }) | undefined;
        const { uiFontSize, ...preferences } = saved?.preferences ?? {};
        return {
          ...current,
          ...saved,
          preferences: {
            ...current.preferences,
            ...preferences,
            fontSize: uiFontSize === 13 ? preferences.fontSize ?? 13 : uiFontSize ?? preferences.fontSize ?? 13,
          },
        };
      },
      partialize: (s) => ({
        ...s,
        profiles: savedProfiles(s),
        requests: s.requests.map((r) => ({
          ...r,
          token: "",
          password: "",
          caCertificatePem: undefined,
          headers: r.headers.filter(
            (h) => !/(authorization|cookie|api.?key|token|secret)/i.test(h.key),
          ),
        })),
        history: persistHistory(s.history),
        localVariables: [],
        globalVariables: s.globalVariables.filter(
          (v) => !v.secret && !/(token|secret|password|api.?key)/i.test(v.key),
        ),
        environments: s.environments.map((e) => ({
          ...e,
          variables: e.variables.filter(
            (v) =>
              !v.secret && !/(token|secret|password|api.?key)/i.test(v.key),
          ),
        })),
      }),
    },
  ),
);

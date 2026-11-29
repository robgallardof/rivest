import Editor, { loader } from "@monaco-editor/react";
import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/editor/editor.api.js";
import "monaco-editor/editor/browser/coreCommands.js";
import "monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js";
import "monaco-editor/editor/contrib/clipboard/browser/clipboard.js";
import "monaco-editor/editor/contrib/contextmenu/browser/contextmenu.js";
import "monaco-editor/editor/contrib/find/browser/findController.js";
import "monaco-editor/editor/contrib/folding/browser/folding.js";
import "monaco-editor/languages/features/json/register.js";
import "monaco-editor/languages/definitions/css/register.js";
import "monaco-editor/languages/definitions/html/register.js";
import "monaco-editor/languages/definitions/javascript/register.js";
import "monaco-editor/languages/definitions/markdown/register.js";
import "monaco-editor/languages/definitions/sql/register.js";
import "monaco-editor/languages/definitions/xml/register.js";
import "monaco-editor/languages/definitions/yaml/register.js";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import JsonWorker from "monaco-editor/languages/features/json/json.worker.js?worker";
import EditorSkeleton from "./EditorSkeleton";
import { isLightTheme, useStore } from "../lib/store";
// Workers and editor are bundled locally: the desktop app never needs a CDN.
self.MonacoEnvironment = {
  getWorker: (_id: string, label: string) =>
    label === "json" ? new JsonWorker() : new EditorWorker(),
};
loader.config({ monaco });
const editorTheme = "rivet";
const editorFontFamily =
  '"Cascadia Mono", Consolas, "SF Mono", Menlo, "DejaVu Sans Mono", monospace';

export default function CodeEditor({
  value,
  label,
  onChange,
  readOnly = false,
  language = "json",
}: {
  value: string;
  label: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  language?: string;
}) {
  const theme = useStore((s) => s.theme);
  const accent = useStore((s) => s.preferences.accent);
  const customPalette = useStore((s) => s.preferences.palette);
  const colorMode = useStore((s) => s.preferences.colorMode);
  const rawFontSize = useStore((s) => s.preferences.fontSize);
  const fontSize =
    Number.isFinite(rawFontSize) && rawFontSize >= 10 && rawFontSize <= 32
      ? rawFontSize
      : 13;
  const lineHeight = Math.round(fontSize * 1.6);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  useEffect(() => {
    let active = true;
    const remeasure = () => {
      if (!active) return;
      monaco.editor.remeasureFonts();
      editorRef.current?.layout();
    };
    void document.fonts.ready.then(remeasure);
    return () => {
      active = false;
    };
  }, [fontSize]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.layout();
      if (readOnly) editor.setScrollPosition({ scrollTop: 0, scrollLeft: 0 });
    });
    return () => cancelAnimationFrame(id);
  }, [value, language, fontSize, readOnly]);
  useEffect(() => {
    const palette = getComputedStyle(document.documentElement);
    const color = (token: string) => {
      const value = palette.getPropertyValue(token).trim();
      return /^#[\da-f]{3}$/i.test(value)
        ? `#${[...value.slice(1)].map((digit) => digit.repeat(2)).join("")}`
        : value;
    };
    monaco.editor.defineTheme(editorTheme, {
      base: isLightTheme(theme, customPalette?.scheme, colorMode) ? "vs" : "vs-dark",
      inherit: false,
      rules: Object.entries({
        "": "--text",
        comment: "--muted",
        string: "--syntax-string",
        "string.value": "--syntax-string",
        "string.key": "--syntax-key",
        "attribute.name": "--syntax-key",
        "attribute.value": "--syntax-string",
        number: "--syntax-number",
        keyword: "--syntax-keyword",
        constant: "--syntax-keyword",
        tag: "--syntax-keyword",
        type: "--syntax-key",
        delimiter: "--muted",
        operator: "--syntax-keyword",
        invalid: "--danger",
      }).map(([token, variable]) => ({ token, foreground: color(variable).slice(1) })),
      colors: {
        "editor.background": color("--input"),
        "editor.foreground": color("--text"),
        "editorLineNumber.foreground": color("--muted"),
        "editorLineNumber.activeForeground": color("--text"),
        "editorCursor.foreground": color("--accent"),
        "editor.selectionBackground": `${color("--accent")}46`,
        "editor.inactiveSelectionBackground": `${color("--accent")}28`,
        "editorWidget.background": color("--panel"),
        "editorWidget.foreground": color("--text"),
        "editorWidget.border": color("--line"),
        "scrollbarSlider.background": `${color("--muted")}55`,
        "scrollbarSlider.hoverBackground": `${color("--muted")}88`,
        "scrollbarSlider.activeBackground": `${color("--accent")}99`,
        "editorError.foreground": color("--danger"),
      },
    });
    monaco.editor.setTheme(editorTheme);
  }, [theme, accent, customPalette, colorMode]);

  return (
    <Editor
      height="100%"
      language={language}
      theme={editorTheme}
      value={value}
      onChange={(v) => onChange?.(v || "")}
      onMount={(editor) => {
        editorRef.current = editor;
        monaco.editor.remeasureFonts();
        requestAnimationFrame(() => editor.layout());
      }}
      loading={<EditorSkeleton />}
      options={{
        readOnly,
        ariaLabel: label,
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
        minimap: { enabled: false },
        fontSize,
        fontFamily: editorFontFamily,
        lineHeight,
        padding: { top: 18, bottom: 18 },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        wordWrap: "on",
        renderLineHighlight: "none",
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        folding: true,
        tabSize: 2,
        contextmenu: true,
      }}
    />
  );
}

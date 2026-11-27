// Tauri's built-in JavaScript API is injected only in the native webview.
declare global {
  interface Window {
    __TAURI__?: {
      core: {
        invoke: <T>(
          command: string,
          args?: Record<string, unknown>,
        ) => Promise<T>;
      };
    };
  }
}
export const isTauri = () => !!window.__TAURI__;
export function invoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!window.__TAURI__)
    return Promise.reject(new Error("Native engine unavailable"));
  return window.__TAURI__.core.invoke<T>(command, args);
}

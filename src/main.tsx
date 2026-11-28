import React from "react";
import ReactDOM from "react-dom/client";
import "./lib/i18n";
import "./styles.css";
import App from "./App";
function ReadyApp() {
  React.useEffect(() => { window.dispatchEvent(new Event("rivet-ready")); }, []);
  return <App />;
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ReadyApp />
  </React.StrictMode>,
);

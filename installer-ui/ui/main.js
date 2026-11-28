const strings = {
  en: {
    language: "Language",
    workspace: "YOUR API WORKSPACE",
    statement: "Make every request count.",
    intro: "A little more focus for everything you build.",
    badge: "WINDOWS DESKTOP",
    title: "Your workspace is waiting.",
    description: "Install Rivet and start building, sending, and exploring API requests in one place.",
    destination: "Installed for this Windows user",
    destinationDetail: "Rivet will appear in your Start menu and installed apps.",
    installing: "Installing Rivet. This may take a moment…",
    install: "Install Rivet",
    local: "Your workspace stays yours.",
    success: "Rivet is ready.",
    successDetail: "Open Rivet from your Start menu to get started.",
    failure: "We couldn't complete the installation. Please try again.",
    retry: "Try again",
    launch: "Open Rivet",
    close: "Close",
    launchFailure: "Rivet could not be opened. You can try again or open it from the Start menu.",
  },
  es: {
    language: "Idioma",
    workspace: "TU ESPACIO PARA APIS",
    statement: "Haz que cada petición cuente.",
    intro: "Más enfoque para todo lo que creas.",
    badge: "APLICACIÓN PARA WINDOWS",
    title: "Tu espacio te espera.",
    description: "Instala Rivet para crear, enviar y explorar peticiones a tus API en un solo lugar.",
    destination: "Instalación para este usuario de Windows",
    destinationDetail: "Rivet aparecerá en el menú Inicio y en las aplicaciones instaladas.",
    installing: "Instalando Rivet. Esto puede tardar un momento…",
    install: "Instalar Rivet",
    local: "Tu espacio de trabajo es tuyo.",
    success: "Rivet está listo.",
    successDetail: "Abre Rivet desde el menú Inicio para comenzar.",
    failure: "No se pudo completar la instalación. Inténtalo de nuevo.",
    retry: "Intentar de nuevo",
    launch: "Abrir Rivet",
    close: "Cerrar",
    launchFailure: "No se pudo abrir Rivet. Inténtalo de nuevo o ábrelo desde el menú Inicio.",
  },
};
const select = document.querySelector("#language");
const button = document.querySelector("#install");
const message = document.querySelector("#message");
let state = "ready";
let failureDetail = "";

function translate() {
  const text = strings[select.value];
  document.documentElement.lang = select.value;
  for (const element of document.querySelectorAll("[data-i18n]")) element.textContent = text[element.dataset.i18n];
  if (state === "success") {
    document.querySelector("#heading").textContent = text.success;
    document.querySelector("#description").textContent = text.successDetail;
  }
  if (state === "error") {
    message.textContent = `${text.failure} ${failureDetail}`;
    button.querySelector("span").textContent = text.retry;
  }
}

select.value = navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
document.querySelector("#year").textContent = String(new Date().getFullYear());
if (window.__TAURI__?.core) {
  window.__TAURI__.core.invoke("version").then((version) => {
    document.querySelector("#version").textContent = `v${version}`;
  }).catch(() => {});
}
select.addEventListener("change", translate);
button.addEventListener("click", async () => {
  state = "installing";
  message.textContent = "";
  button.disabled = true;
  document.querySelector("#progress").hidden = false;
  try {
    await window.__TAURI__.core.invoke("install");
    state = "success";
    document.querySelector("#details").hidden = true;
    button.hidden = true;
    document.querySelector("#finish-actions").hidden = false;
    translate();
  } catch (error) {
    state = "error";
    failureDetail = String(error);
    button.disabled = false;
    translate();
  } finally {
    document.querySelector("#progress").hidden = true;
  }
});
translate();

document.querySelector("#launch").addEventListener("click", async (event) => {
  event.currentTarget.disabled = true;
  message.textContent = "";
  try {
    await window.__TAURI__.core.invoke("launch");
  } catch (error) {
    message.textContent = `${strings[select.value].launchFailure} ${String(error)}`;
    event.currentTarget.disabled = false;
  }
});
document.querySelector("#close").addEventListener("click", () => window.__TAURI__.core.invoke("close_installer"));

(() => {
  let language = navigator.language.slice(0, 2).toLowerCase();
  try { language = JSON.parse(localStorage.getItem('rivet-workspace-v1') || '{}').state?.language || language; } catch { /* Use the system language. */ }
  const text = {
    en: ['Starting your workspace…', 'Rivest is taking longer than expected to start.', 'Try again'],
    es: ['Preparando tu espacio de trabajo…', 'Rivest está tardando más de lo esperado en iniciar.', 'Intentar de nuevo'],
    pt: ['Preparando seu espaço de trabalho…', 'O Rivest está demorando mais que o esperado para iniciar.', 'Tentar novamente'],
    fr: ['Préparation de votre espace de travail…', 'Rivest met plus de temps que prévu à démarrer.', 'Réessayer'],
    de: ['Dein Arbeitsbereich wird vorbereitet…', 'Rivest benötigt länger als erwartet zum Starten.', 'Erneut versuchen'],
    it: ['Preparazione dello spazio di lavoro…', 'Rivest sta impiegando più tempo del previsto ad avviarsi.', 'Riprova'],
  }[language] || ['Starting your workspace…', 'Rivest is taking longer than expected to start.', 'Try again'];
  const loader = document.getElementById('startup-loader');
  const started = performance.now();
  const status = document.getElementById('startup-status');
  const retry = document.getElementById('startup-retry');
  status.textContent = text[0];
  retry.textContent = text[2];
  retry.addEventListener('click', () => location.reload());
  const showRetry = () => { if (loader.isConnected) { status.textContent = text[1]; retry.hidden = false; } };
  const timer = setTimeout(showRetry, 15000);
  window.addEventListener('error', (event) => { if (event.error || event.target instanceof HTMLScriptElement) showRetry(); }, true);
  window.addEventListener('unhandledrejection', showRetry);
  window.addEventListener('rivet-ready', () => {
    clearTimeout(timer);
    setTimeout(() => loader.remove(), Math.max(0, 700 - (performance.now() - started)));
  }, { once: true });
})();

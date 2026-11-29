(() => {
  let language = navigator.language.slice(0, 2).toLowerCase();
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem('rivet-workspace-v1') || '{}').state || null;
    if (saved?.language) language = saved.language;
  } catch { /* Use the system language. */ }
  const text = {
    en: ['Starting your workspace…', 'Rivest is taking longer than expected to start.', 'Try again'],
    es: ['Preparando tu espacio de trabajo…', 'Rivest está tardando más de lo esperado en iniciar.', 'Intentar de nuevo'],
    pt: ['Preparando seu espaço de trabalho…', 'O Rivest está demorando mais que o esperado para iniciar.', 'Tentar novamente'],
    fr: ['Préparation de votre espace de travail…', 'Rivest met plus de temps que prévu à démarrer.', 'Réessayer'],
    de: ['Dein Arbeitsbereich wird vorbereitet…', 'Rivest benötigt länger als erwartet zum Starten.', 'Erneut versuchen'],
    it: ['Preparazione dello spazio di lavoro…', 'Rivest sta impiegando più tempo del previsto ad avviarsi.', 'Riprova'],
  }[language] || ['Starting your workspace…', 'Rivest is taking longer than expected to start.', 'Try again'];
  const loader = document.getElementById('startup-loader');
  if (!loader) return;
  const lightThemes = new Set(['light', 'paper', 'mist', 'rose', 'lavender', 'sand', 'jade', 'ivory']);
  const colorMode = saved?.preferences?.colorMode;
  const prefersLight = colorMode === 'light' || (!colorMode && (saved?.theme ? lightThemes.has(saved.theme) : window.matchMedia('(prefers-color-scheme: light)').matches));
  if (prefersLight) {
    loader.dataset.startupTheme = 'light';
    document.documentElement.style.background = '#fbfcf9';
    document.body.style.background = '#fbfcf9';
  }
  const started = performance.now();
  const status = document.getElementById('startup-status');
  const retry = document.getElementById('startup-retry');
  status.textContent = text[0];
  retry.textContent = text[2];
  retry.addEventListener('click', () => location.reload());
  const showRetry = () => { if (loader.isConnected && !loader.classList.contains('startup-done')) { status.textContent = text[1]; retry.hidden = false; } };
  const onError = (event) => { if (event.error || event.target instanceof HTMLScriptElement) showRetry(); };
  const timer = setTimeout(showRetry, 15000);
  window.addEventListener('error', onError, true);
  window.addEventListener('unhandledrejection', showRetry);
  const cleanup = () => {
    if (!loader.isConnected) return;
    loader.hidden = true;
    loader.remove();
    document.documentElement.style.removeProperty('background');
    document.body.style.removeProperty('background');
    // Force a clean compositor repaint in WebView2 after removing the full-screen fixed overlay.
    void document.documentElement.offsetHeight;
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  };
  window.addEventListener('rivet-ready', () => {
    clearTimeout(timer);
    window.removeEventListener('error', onError, true);
    window.removeEventListener('unhandledrejection', showRetry);
    const delay = Math.max(0, 420 - (performance.now() - started));
    setTimeout(() => {
      if (!loader.isConnected) return;
      loader.classList.add('startup-done');
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(cleanup, reduced ? 0 : 180);
    }, delay);
  }, { once: true });
})();

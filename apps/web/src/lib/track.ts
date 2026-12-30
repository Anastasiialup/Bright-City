type Step = 'visit' | 'event_view' | 'register_open' | 'auth_view';

/** Надсилає лише назву кроку. Ані cookie, ані ідентифікатора людини в запиті немає. */
export function track(name: Step, details: { eventId?: string; from?: string } = {}) {
  void fetch('/api/metrics/step', { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, ...details }) }).catch(() => undefined);
}

let sent = 0;
/** Збої в браузері: не більше трьох за вкладку, щоб одна поломка не засипала сервер. */
export function reportError(error: unknown) {
  if (sent >= 3 || !(error instanceof Error) || /extension:\/\//.test(error.stack ?? '')) return;
  sent += 1;
  void fetch('/api/metrics/error', { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: (error.message || 'Error').slice(0, 900), stack: error.stack?.slice(0, 5000), path: window.location.pathname }) }).catch(() => undefined);
}
export function watchErrors() {
  const onError = (event: ErrorEvent) => reportError(event.error);
  const onReject = (event: PromiseRejectionEvent) => reportError(event.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onReject);
  return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onReject); };
}

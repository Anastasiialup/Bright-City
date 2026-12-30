import type { Instrumentation } from 'next';

/** Збої під час створення сторінок на сервері потрапляють у ту саму панель, що й решта. */
export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  const { message, stack } = error instanceof Error ? error : new Error(String(error));
  const api = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
  await fetch(`${api}/api/metrics/error`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-revalidate-secret': process.env.REVALIDATE_SECRET ?? '' },
    body: JSON.stringify({ message: (message || 'Error').slice(0, 900), stack: stack?.slice(0, 5000), path: request.path.split('?')[0].slice(0, 400) }), signal: AbortSignal.timeout(4000),
  }).catch(() => undefined);
};

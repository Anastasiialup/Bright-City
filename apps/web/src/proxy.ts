import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';

const intl = createMiddleware(routing);
/** У цих адресах є код квитка, а він пишеться великими літерами. */
const CASE_SENSITIVE = /^(\/en)?\/(checkin|account\/tickets)\//;

export default function proxy(req: NextRequest) {
  const url = req.nextUrl.clone();
  let { pathname } = url;

  if (!CASE_SENSITIVE.test(pathname)) pathname = pathname.replace(/%[0-9a-f]{2}|[A-Z]+/gi, (part) => (part[0] === '%' ? part : part.toLowerCase()));
  pathname = pathname.replace(/^\/(ua|uk)(?=\/|$)/, '').replace(/\/index\.(php|html)$/, '') || '/';
  const firstPage = url.searchParams.get('page') === '1';
  if (firstPage) url.searchParams.delete('page');

  if (pathname !== url.pathname || firstPage) {
    url.pathname = pathname;
    return NextResponse.redirect(url, 301);
  }

  // Вибір міста у формі веде на сторінку міста: /events/music?city=lviv → /lviv/music
  const catalog = pathname.match(/^(\/en)?\/events(?:\/([a-z0-9-]+))?$/);
  const city = url.searchParams.get('city');
  if (catalog && city !== null) {
    url.searchParams.delete('city');
    if (/^[a-z0-9-]+$/.test(city)) url.pathname = `${catalog[1] ?? ''}/${city}/${catalog[2] ?? 'events'}`;
    return NextResponse.redirect(url, 307);
  }

  // Повторний візит: відкриваємо головну останньою обраною мовою.
  if (pathname === '/' && req.cookies.get('bc_lang')?.value === 'en') {
    url.pathname = '/en';
    const res = NextResponse.redirect(url, 307);
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  }
  return intl(req);
}

export const config = {
  matcher: ['/((?!api/|uploads/|_next/|revalidate|.*\\.(?:ico|svg|png|jpg|webp|txt|xml|webmanifest)$).*)'],
};

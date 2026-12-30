import type { MetadataRoute } from 'next';
import { INDEXABLE, SITE_URL } from '@/lib/site';

export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
  if (!INDEXABLE) return { rules: { userAgent: '*', disallow: '/' } };
  const hidden = ['/account', '/organizer/', '/organizer$', '/admin', '/checkin', '/invite', '/unsubscribe'];
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', ...hidden, ...hidden.map((path) => `/en${path}`)] }, sitemap: `${SITE_URL}/sitemap.xml` };
}

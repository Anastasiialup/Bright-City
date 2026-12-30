import type { Locale } from '@/i18n/routing';
import { pageContent } from '@/lib/api';
import { ogImage } from '@/lib/og';

export async function GET(_: Request, { params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  return ogImage({ title: (await pageContent('home', locale)).h1 ?? '', lines: [], wall: '#1f4f9c' });
}

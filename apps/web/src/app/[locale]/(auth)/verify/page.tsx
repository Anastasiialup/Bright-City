import type { Search } from '@/components/catalog';
import { VerifyForm } from '@/components/auth-forms';

import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('auth', 'verifyTitle');

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  return <VerifyForm token={String(search.token ?? '')} />;
}

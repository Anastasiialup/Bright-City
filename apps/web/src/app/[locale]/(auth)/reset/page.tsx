import type { Search } from '@/components/catalog';
import { ResetForm } from '@/components/auth-forms';

import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('auth', 'resetTitle');

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  return <ResetForm token={String(search.token ?? '')} />;
}

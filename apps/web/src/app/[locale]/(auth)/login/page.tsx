import type { Search } from '@/components/catalog';
import { LoginForm } from '@/components/auth-forms';
import { api } from '@/lib/api';
import { privateMetadata, safeNext } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('auth', 'login');

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  return <LoginForm providers={await api.providers()} next={safeNext(search.next)} initialError={typeof search.error === 'string' ? search.error : undefined} />;
}

import type { Search } from '@/components/catalog';
import { RegisterForm } from '@/components/auth-forms';
import { Captcha } from '@/components/captcha';
import { api } from '@/lib/api';
import { privateMetadata, safeNext } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('auth', 'register');

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  return <RegisterForm providers={await api.providers()} next={safeNext(search.next)} captcha={<Captcha />} />;
}

import type { Search } from '@/components/catalog';
import { MailChoice } from '@/components/link-actions';
import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('unsubscribe', 'title');
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const { kind, token } = await searchParams;
  return <MailChoice kind={String(kind ?? '')} token={String(token ?? '')} />;
}

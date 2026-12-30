import type { Search } from '@/components/catalog';
import { AcceptInvite } from '@/components/link-actions';
import { requireMe } from '@/lib/api';
import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('invite', 'title');
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const token = String((await searchParams).token ?? '');
  await requireMe(`/invite?token=${encodeURIComponent(token)}`);
  return <AcceptInvite token={token} />;
}

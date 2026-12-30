import type { ReactNode } from 'react';
import { MoreMessages } from '@/lib/private-page';

export const dynamic = 'force-dynamic';
export default function AppLayout({ children }: { children: ReactNode }) {
  return <MoreMessages sections={['account', 'auth', 'org', 'form', 'checkin', 'admin', 'contact', 'invite']}><div className="wrap page">{children}</div></MoreMessages>;
}

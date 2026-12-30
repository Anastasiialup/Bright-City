import type { ReactNode } from 'react';
import { MoreMessages } from '@/lib/private-page';

export const dynamic = 'force-dynamic';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <MoreMessages sections={['auth', 'unsubscribe']}><div className="wrap page">{children}</div></MoreMessages>;
}

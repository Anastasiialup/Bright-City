import { Checkin } from '@/components/checkin';
import { requireMe } from '@/lib/api';
import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('checkin', 'title');
export default async function CheckinPage({ params }: { params: Promise<{ code?: string[] }> }) {
  const code = (await params).code?.[0];
  await requireMe(code ? `/checkin/${code}` : '/checkin');
  return <Checkin key={code} code={code} />;
}

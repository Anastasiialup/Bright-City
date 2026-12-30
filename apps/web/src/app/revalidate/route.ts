import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';

const TAGS = ['events', 'categories', 'articles', 'pages', 'settings'];
const hash = (value: string) => createHash('sha256').update(value).digest();

/** Викликає лише API після змін у подіях, статтях чи налаштуваннях. */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || !timingSafeEqual(hash(req.headers.get('x-revalidate-secret') ?? ''), hash(secret))) return new Response(null, { status: 404 });
  const { tags } = (await req.json()) as { tags?: string[] };
  for (const tag of tags ?? []) if (TAGS.includes(tag)) revalidateTag(tag, { expire: 0 });
  return Response.json({ ok: true });
}

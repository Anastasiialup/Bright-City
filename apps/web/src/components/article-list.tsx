import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { fullDate, pick } from '@/lib/format';
import type { ArticleCard } from '@/lib/types';
import { Poster } from './poster';

export function ArticleList({ articles, level = 3 }: { articles: ArticleCard[]; level?: 2 | 3 }) {
  const locale = useLocale();
  const Heading = `h${level}` as 'h3';
  return (
    <ul className="articles">
      {articles.map((a) => (
        <li key={a.slug}>
          <Poster slug={a.slug} category={a.category?.slug ?? 'city'} image={a.image} alt={a.imageAlt} locale={locale} sizes="(max-width: 700px) 100vw, 33vw" />
          <Heading><Link href={`/blog/${a.slug}`}>{pick(a.title, locale)}</Link></Heading>
          <p>{pick(a.excerpt, locale)}</p>
          <time dateTime={a.publishedAt}>{fullDate(a.publishedAt, locale)}</time>
        </li>
      ))}
    </ul>
  );
}

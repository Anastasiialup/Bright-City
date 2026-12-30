import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export default function NotFound() {
  const t = useTranslations('errors');
  return (
    <div className="wrap page narrow lost">
      <h1>{t('notFoundTitle')}</h1>
      <p className="lead">{t('notFoundText')}</p>
      <p><Link className="button" href="/events">{t('toUpcoming')}</Link></p>
      <ul className="contacts-line"><li><Link href="/">{t('toHome')}</Link></li><li><Link href="/blog">{t('toBlog')}</Link></li></ul>
    </div>
  );
}

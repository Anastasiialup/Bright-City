import type { MailCopy } from '../db/schema.js';

type Template = { vars: string[]; uk: MailCopy; en: MailCopy };
const c = (subject: string, body: string, button = ''): MailCopy => ({ subject, body, button });
const EVENT = ['name', 'event', 'when', 'where'];

/** Типові тексти. Адміністратор може змінити їх у панелі, а кнопка «Повернути типовий» бере звідси. */
export const TEMPLATES = {
  verify: { vars: ['name'],
    uk: c('Підтвердіть пошту', 'Вітаємо, {{name}}!\n\nЩоб завершити створення акаунта, підтвердіть цю адресу. Посилання діє добу.', 'Підтвердити пошту'),
    en: c('Confirm your email', 'Hi {{name}},\n\nConfirm this address to finish setting up your account. The link works for 24 hours.', 'Confirm email') },
  reset: { vars: ['name'],
    uk: c('Новий пароль', 'Ви попросили змінити пароль. Посилання діє годину.\n\nЯкщо це були не ви, нічого не робіть: пароль залишиться старим.', 'Задати новий пароль'),
    en: c('Reset your password', 'You asked to change your password. The link works for one hour.\n\nIf this wasn’t you, do nothing and your password stays the same.', 'Set a new password') },
  ticket: { vars: [...EVENT, 'code', 'count', 'stream'],
    uk: c('Ваш квиток: {{event}}', '{{name}}, місце за вами.\n\n{{event}}\n{{when}}\n{{where}}\n\n{{stream}}\n\nКвитків: {{count}}, замовлення {{code}}. Покажіть QR-код на вході.', 'Відкрити квиток'),
    en: c('Your ticket: {{event}}', '{{name}}, your place is booked.\n\n{{event}}\n{{when}}\n{{where}}\n\n{{stream}}\n\nTickets: {{count}}, order {{code}}. Show the QR code at the door.', 'Open ticket') },
  payment: { vars: [...EVENT, 'amount', 'until', 'code'],
    uk: c('Оплатіть квиток: {{event}}', '{{name}}, ми тримаємо для вас місце до {{until}}.\n\n{{event}}\n{{when}}\n{{where}}\n\nДо сплати {{amount}} грн переказом на картку. У призначенні вкажіть номер замовлення {{code}}. Реквізити на сторінці замовлення.', 'Перейти до оплати'),
    en: c('Pay for your ticket: {{event}}', '{{name}}, we’re holding your place until {{until}}.\n\n{{event}}\n{{when}}\n{{where}}\n\nThe total is {{amount}} UAH by card transfer. Put order number {{code}} in the payment note. The card details are on the order page.', 'Go to payment') },
  payment_claimed: { vars: ['event', 'guest', 'amount', 'code'],
    uk: c('Перевірте переказ: {{code}}', '{{guest}} повідомляє про переказ {{amount}} грн за «{{event}}».\n\nЗнайдіть платіж із призначенням {{code}} і підтвердьте його. Після цього людина отримає квиток.', 'Перевірити оплату'),
    en: c('Check a transfer: {{code}}', '{{guest}} says they’ve sent {{amount}} UAH for “{{event}}”.\n\nFind the payment marked {{code}} and confirm it. They’ll then get their ticket.', 'Check payment') },
  payment_rejected: { vars: ['name', 'event', 'code', 'amount'],
    uk: c('Оплату не знайдено: {{event}}', '{{name}}, організатор не знайшов переказ {{amount}} грн за замовленням {{code}}, тому місце звільнено.\n\nЯкщо ви переказали гроші, надішліть організатору квитанцію: його контакти є на сторінці події.', 'Сторінка події'),
    en: c('Payment not found: {{event}}', '{{name}}, the organiser couldn’t find your {{amount}} UAH transfer for order {{code}}, so the place has been released.\n\nIf you did send the money, forward the receipt to the organiser. Their contacts are on the event page.', 'Event page') },
  hold_expired: { vars: ['name', 'event', 'code'],
    uk: c('Час на оплату минув: {{event}}', '{{name}}, ми не дочекалися оплати замовлення {{code}} і звільнили місце.\n\nЯкщо ви ще хочете прийти, зареєструйтеся знову.', 'Сторінка події'),
    en: c('Your hold has ended: {{event}}', '{{name}}, we didn’t receive payment for order {{code}}, so the place has been released.\n\nIf you’d still like to come, register again.', 'Event page') },
  refund_request: { vars: ['event', 'guest', 'amount', 'code', 'email'],
    uk: c('Поверніть кошти: {{code}}', '{{guest}} ({{email}}) скасовує участь у події «{{event}}». Оплачено {{amount}} грн, замовлення {{code}}.\n\nЗв’яжіться з людиною та поверніть кошти за вашими умовами участі.', 'Учасники'),
    en: c('Refund needed: {{code}}', '{{guest}} ({{email}}) has cancelled their place at “{{event}}”. They paid {{amount}} UAH, order {{code}}.\n\nContact them and refund the money under your terms of attendance.', 'Attendees') },
  waitlist: { vars: EVENT,
    uk: c('Ви в черзі: {{event}}', '{{event}}\n{{when}}\n\nУсі місця зайняті, тож ми додали вас до листа очікування. Щойно місце звільниться, ви отримаєте лист.', 'Сторінка події'),
    en: c('You’re on the waitlist: {{event}}', '{{event}}\n{{when}}\n\nAll places are taken, so we’ve added you to the waitlist. If a place opens up, we’ll email you.', 'Event page') },
  cancelled: { vars: EVENT,
    uk: c('Подію скасовано: {{event}}', 'Організатор скасував подію «{{event}}», яка мала відбутися {{when}}.\n\nВаш квиток більше не дійсний. Якщо ви платили за участь, зверніться до організатора щодо повернення коштів.', 'Знайти іншу подію'),
    en: c('Event cancelled: {{event}}', 'The organiser has cancelled “{{event}}”, planned for {{when}}.\n\nYour ticket is no longer valid. If you paid to attend, contact the organiser about a refund.', 'Find another event') },
  changed: { vars: EVENT,
    uk: c('Зміни в події: {{event}}', 'Змінилися час або місце. Ось як тепер:\n\n{{event}}\n{{when}}\n{{where}}\n\nВаша реєстрація діє й далі.', 'Сторінка події'),
    en: c('Event updated: {{event}}', 'The time or place has changed. The new details:\n\n{{event}}\n{{when}}\n{{where}}\n\nYour registration still stands.', 'Event page') },
  message: { vars: ['event', 'text', 'organizer'],
    uk: c('{{event}}: повідомлення від організатора', '{{text}}\n\n{{organizer}}', 'Сторінка події'),
    en: c('{{event}}: message from the organiser', '{{text}}\n\n{{organizer}}', 'Event page') },
  reminder_day: { vars: [...EVENT, 'stream'],
    uk: c('Уже скоро: {{event}}', '{{name}}, нагадуємо про вашу подію.\n\n{{event}}\n{{when}}\n{{where}}\n\n{{stream}}\n\nНе зможете прийти? Скасуйте реєстрацію, і місце дістанеться іншим.', 'Мій квиток'),
    en: c('Coming up: {{event}}', '{{name}}, a reminder about your event.\n\n{{event}}\n{{when}}\n{{where}}\n\n{{stream}}\n\nCan’t make it? Cancel your registration so someone else gets the place.', 'My ticket') },
  reminder_hours: { vars: [...EVENT, 'stream'],
    uk: c('Сьогодні: {{event}}', 'До зустрічі зовсім скоро.\n\n{{event}}\n{{when}}\n{{where}}\n\n{{stream}}\n\nПідготуйте QR-код, щоб швидко пройти.', 'Мій квиток'),
    en: c('Today: {{event}}', 'See you very soon.\n\n{{event}}\n{{when}}\n{{where}}\n\n{{stream}}\n\nHave your QR code ready for a quick check-in.', 'My ticket') },
  approved: { vars: ['event'],
    uk: c('Опубліковано: {{event}}', 'Подія «{{event}}» вже на сайті.', 'Переглянути'),
    en: c('Published: {{event}}', '“{{event}}” is now live.', 'View event') },
  rejected: { vars: ['event', 'reason'],
    uk: c('Потрібні правки: {{event}}', 'Подію «{{event}}» поки не опубліковано.\n\n{{reason}}\n\nВиправте це й надішліть подію на перевірку ще раз.', 'Мої події'),
    en: c('Changes needed: {{event}}', '“{{event}}” hasn’t been published yet.\n\n{{reason}}\n\nMake the changes and send it for review again.', 'My events') },
  promotion_active: { vars: ['event', 'until'],
    uk: c('Просування увімкнено: {{event}}', 'Оплату отримано. Подію «{{event}}» просуваємо до {{until}}.', 'Мої події'),
    en: c('Promotion is on: {{event}}', 'We’ve received your payment. “{{event}}” is promoted until {{until}}.', 'My events') },
  promotion_rejected: { vars: ['event', 'code'],
    uk: c('Оплату просування не знайдено', 'Ми не знайшли переказ із призначенням {{code}} за просування події «{{event}}». Якщо гроші надіслано, напишіть нам.', 'Мої події'),
    en: c('Promotion payment not found', 'We couldn’t find a transfer marked {{code}} for promoting “{{event}}”. If you’ve sent the money, write to us.', 'My events') },
  digest: { vars: ['name', 'list'],
    uk: c('Нові події, на які ви підписані', '{{name}}, з’явилося нове:\n\n{{list}}', 'Усі події'),
    en: c('New events you follow', '{{name}}, here’s what’s new:\n\n{{list}}', 'All events') },
  subscribe: { vars: [],
    uk: c('Підтвердіть підписку', 'Ви попросили надсилати нові добірки подій на цю адресу. Якщо це були не ви, просто видаліть лист.', 'Підтвердити підписку'),
    en: c('Confirm your subscription', 'You asked us to send event round-ups to this address. If this wasn’t you, just delete this email.', 'Confirm subscription') },
  invite: { vars: ['organizer'],
    uk: c('{{organizer}} запрошує вас у команду', 'Ви зможете перевіряти квитки на вході подій «{{organizer}}». Запрошення діє тиждень.', 'Прийняти запрошення'),
    en: c('{{organizer}} has invited you to the team', 'You’ll be able to check tickets at events by {{organizer}}. The invitation is valid for a week.', 'Accept invitation') },
} satisfies Record<string, Template>;

export type TemplateKey = keyof typeof TEMPLATES;
export const isTemplate = (key: string): key is TemplateKey => Object.hasOwn(TEMPLATES, key);

/** Підставляє значення. Порожні змінні прибирають і свій рядок, щоб не лишати дірок. */
export function fill(text: string, vars: Record<string, string>) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => (Object.hasOwn(vars, key) ? vars[key] : '')).replace(/\n{3,}/g, '\n\n').trim();
}
export const unknownVars = (key: TemplateKey, copy: MailCopy) =>
  [...`${copy.subject} ${copy.body} ${copy.button}`.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)].map((m) => m[1]).filter((name) => !(TEMPLATES[key].vars as string[]).includes(name));

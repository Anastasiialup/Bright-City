import type { L10n, Seo } from '../db/schema.js';

type CategorySeed = { slug: string; name: L10n; intro: L10n; children?: { slug: string; name: L10n }[] };
const t = (uk: string, en: string): L10n => ({ uk, en });

export const CATEGORIES: CategorySeed[] = [
  { slug: 'music', name: t('Музика', 'Music'), intro: t('Концерти, джеми та вечірки: від камерної музики до електроніки.', 'Concerts, jams and parties, from chamber music to electronic nights.'), children: [
    { slug: 'concerts', name: t('Концерти', 'Concerts') }, { slug: 'open-mic', name: t('Відкриті мікрофони', 'Open mics') }] },
  { slug: 'education', name: t('Освіта', 'Learning'), intro: t('Лекції, мітапи й курси, після яких хочеться спробувати самому.', 'Talks, meetups and courses that make you want to try it yourself.'), children: [
    { slug: 'it', name: t('IT', 'Tech') }, { slug: 'lectures', name: t('Лекції', 'Talks') }, { slug: 'languages', name: t('Мови', 'Languages') }] },
  { slug: 'workshops', name: t('Майстер-класи', 'Workshops'), intro: t('Заняття, з яких ідуть із готовою річчю або новою навичкою.', 'Sessions you leave with a finished piece or a new skill.'), children: [
    { slug: 'crafts', name: t('Ремесла', 'Crafts') }, { slug: 'cooking', name: t('Кулінарія', 'Cooking') }] },
  { slug: 'stage', name: t('Кіно й театр', 'Film and theatre'), intro: t('Вистави, покази й обговорення після титрів.', 'Plays, screenings and conversations after the credits.') },
  { slug: 'sport', name: t('Спорт', 'Sport'), intro: t('Забіги, турніри та тренування для початківців і досвідчених.', 'Runs, tournaments and training for beginners and regulars.') },
  { slug: 'business', name: t('Бізнес', 'Business'), intro: t('Зустрічі для підприємців і тих, хто тільки збирається почати справу.', 'Meetings for business owners and people about to start.') },
  { slug: 'city', name: t('Місто й спільноти', 'City and community'), intro: t('Екскурсії, ярмарки, толоки та волонтерські ініціативи.', 'Walks, fairs, clean-ups and volunteer projects.') },
  { slug: 'kids', name: t('Дітям і родинам', 'Kids and family'), intro: t('Куди піти разом із дітьми у вихідні.', 'Places to go with children at the weekend.') },
];

/** Обласні центри й Кривий Ріг. Інші міста додаються в адмін-панелі. */
export const CITIES: { slug: string; name: L10n; locative: L10n }[] = [
  { slug: 'kyiv', name: t('Київ', 'Kyiv'), locative: t('в Києві', 'in Kyiv') },
  { slug: 'lviv', name: t('Львів', 'Lviv'), locative: t('у Львові', 'in Lviv') },
  { slug: 'odesa', name: t('Одеса', 'Odesa'), locative: t('в Одесі', 'in Odesa') },
  { slug: 'kharkiv', name: t('Харків', 'Kharkiv'), locative: t('в Харкові', 'in Kharkiv') },
  { slug: 'dnipro', name: t('Дніпро', 'Dnipro'), locative: t('у Дніпрі', 'in Dnipro') },
  { slug: 'zaporizhzhia', name: t('Запоріжжя', 'Zaporizhzhia'), locative: t('в Запоріжжі', 'in Zaporizhzhia') },
  { slug: 'vinnytsia', name: t('Вінниця', 'Vinnytsia'), locative: t('у Вінниці', 'in Vinnytsia') },
  { slug: 'zhytomyr', name: t('Житомир', 'Zhytomyr'), locative: t('в Житомирі', 'in Zhytomyr') },
  { slug: 'ivano-frankivsk', name: t('Івано-Франківськ', 'Ivano-Frankivsk'), locative: t('в Івано-Франківську', 'in Ivano-Frankivsk') },
  { slug: 'kropyvnytskyi', name: t('Кропивницький', 'Kropyvnytskyi'), locative: t('у Кропивницькому', 'in Kropyvnytskyi') },
  { slug: 'kryvyi-rih', name: t('Кривий Ріг', 'Kryvyi Rih'), locative: t('у Кривому Розі', 'in Kryvyi Rih') },
  { slug: 'lutsk', name: t('Луцьк', 'Lutsk'), locative: t('в Луцьку', 'in Lutsk') },
  { slug: 'mykolaiv', name: t('Миколаїв', 'Mykolaiv'), locative: t('в Миколаєві', 'in Mykolaiv') },
  { slug: 'poltava', name: t('Полтава', 'Poltava'), locative: t('в Полтаві', 'in Poltava') },
  { slug: 'rivne', name: t('Рівне', 'Rivne'), locative: t('у Рівному', 'in Rivne') },
  { slug: 'sumy', name: t('Суми', 'Sumy'), locative: t('в Сумах', 'in Sumy') },
  { slug: 'ternopil', name: t('Тернопіль', 'Ternopil'), locative: t('у Тернополі', 'in Ternopil') },
  { slug: 'uzhhorod', name: t('Ужгород', 'Uzhhorod'), locative: t('в Ужгороді', 'in Uzhhorod') },
  { slug: 'kherson', name: t('Херсон', 'Kherson'), locative: t('у Херсоні', 'in Kherson') },
  { slug: 'khmelnytskyi', name: t('Хмельницький', 'Khmelnytskyi'), locative: t('у Хмельницькому', 'in Khmelnytskyi') },
  { slug: 'cherkasy', name: t('Черкаси', 'Cherkasy'), locative: t('у Черкасах', 'in Cherkasy') },
  { slug: 'chernivtsi', name: t('Чернівці', 'Chernivtsi'), locative: t('у Чернівцях', 'in Chernivtsi') },
  { slug: 'chernihiv', name: t('Чернігів', 'Chernihiv'), locative: t('у Чернігові', 'in Chernihiv') },
];

export const PAGES: Record<string, Seo> = {
  home: {
    uk: { title: 'Афіша подій України: концерти, лекції, майстер-класи', description: 'Події в містах України: концерти, лекції, майстер-класи та зустрічі. Оберіть місто, знайдіть подію на сьогодні чи вихідні й запишіться онлайн.', h1: 'Куди піти сьогодні',
      body: `## Афіша українських міст в одному місці
Події зазвичай розкидані по сторінках закладів, чатах і паперових оголошеннях. Тут вони зібрані разом: концерти, лекції, майстер-класи, вистави, спортивні та родинні зустрічі. Оберіть своє місто або шукайте по всій Україні, а потім відфільтруйте за датою, форматом, ціною та наявністю місць.

## Як записатися на подію
Відкрийте сторінку події та натисніть «Зареєструватися». Квиток із QR-кодом з’явиться у вашому кабінеті й прийде на пошту. Якщо плани змінилися, реєстрацію можна скасувати, і місце отримає наступна людина з черги.

## Проводите події самі?
Створіть сторінку організатора, опишіть подію та надішліть її на перевірку. Після публікації ви бачитимете список учасників, кількість вільних місць і перегляди, а на вході скануватимете квитки звичайним телефоном.` },
    en: { title: 'What’s on in Ukraine: concerts, talks and workshops', description: 'Events in cities across Ukraine: concerts, talks, workshops and meetups. Pick a city, find something for tonight or the weekend and book online.', h1: 'What’s on tonight',
      body: `## What’s on across Ukraine, in one place
Events are usually scattered across venue pages, group chats and paper notices. Here they sit together: concerts, talks, workshops, plays, sport and family days. Pick your city or search the whole country, then filter by date, format, price and available places.

## How to book
Open an event page and press “Register”. A ticket with a QR code appears in your account and arrives by email. If your plans change, cancel the registration and the next person on the waitlist gets your place.

## Running events yourself?
Set up an organiser page, describe your event and send it for review. Once it’s published you’ll see who is coming, how many places are left and how many people viewed the page. At the door, scan tickets with any phone.` },
  },
  events: {
    uk: { title: 'Усі події України', description: 'Повний перелік майбутніх подій: фільтруйте за датою, містом, форматом і наявністю місць та записуйтеся онлайн.', h1: 'Усі події' },
    en: { title: 'All events in Ukraine', description: 'Every upcoming event in one list. Filter by date, city, format and available places, then register online.', h1: 'All events' },
  },
  blog: {
    uk: { title: 'Блог про події в містах України', description: 'Добірки подій, поради організаторам і розповіді про місця, де вони відбуваються.', h1: 'Блог' },
    en: { title: 'Blog about events in Ukraine', description: 'Event round-ups, advice for organisers and stories about the places that host them.', h1: 'Blog' },
  },
  about: {
    uk: { title: 'Про нас', description: 'Навіщо ми збираємо події українських міст в одному місці та як працює платформа.', h1: 'Про нас',
      body: `Ми робимо місце, де люди знаходять події у своєму місті, а організатори знаходять своїх людей.

## Чому ми це почали
Про більшість подій у місті дізнаєшся випадково: з допису, який хтось поширив, або з афіші, повз яку пройшов уже після концерту. Організаторам теж непросто, адже списки гостей доводиться вести в таблицях, а про зміни писати кожному окремо.

## Що ми робимо
- Збираємо події різних міст в одному переліку, де їх легко шукати й порівнювати.
- Даємо організаторам прості інструменти: реєстрацію, чергу очікування, QR-квитки та статистику.
- Перевіряємо кожну подію перед публікацією, щоб на сайті не було вигаданих заходів.

## Для кого ця платформа
Для студентів, родин і всіх, хто шукає, чим зайнятися ввечері. Для закладів, освітніх проєктів, волонтерів і бізнесу, які збирають людей. Поки що працюємо в Україні й додаємо міста, щойно там з’являються організатори.` },
    en: { title: 'About us', description: 'Why we gather events from Ukrainian cities in one place and how the platform works.', h1: 'About us',
      body: `We’re building a place where people find events in their city, and organisers find their people.

## Why we started
You hear about most events in the city by chance: a post someone shared, or a poster you pass the day after the concert. It’s no easier for organisers, who keep guest lists in spreadsheets and message everyone separately when plans change.

## What we do
- Gather events from different cities in one list that is easy to search and compare.
- Give organisers simple tools: registration, a waitlist, QR tickets and statistics.
- Check every event before it goes live, so there are no made-up listings.

## Who it’s for
Students, families and anyone looking for something to do tonight. Venues, learning projects, volunteers and businesses that bring people together. We work in Ukraine for now and add cities as organisers join.` },
  },
  contacts: {
    uk: { title: 'Контакти', description: 'Напишіть нам про подію, помилку на сайті чи співпрацю.', h1: 'Контакти' },
    en: { title: 'Contact us', description: 'Write to us about an event, a problem on the site or working together.', h1: 'Contact us' },
  },
  payment: {
    uk: { title: 'Оплата й умови участі', description: 'Як оплатити участь у платній події, скасувати реєстрацію та повернути кошти.', h1: 'Оплата й умови',
      body: `## Скільки коштує користування сайтом
Пошук подій, реєстрація та створення подій безкоштовні.

## Як оплатити платну подію
Якщо участь платна, ціна вказана на сторінці події. Після запису ми 24 години тримаємо для вас місце й показуємо картку, на яку треба переказати гроші. У призначенні вкажіть номер замовлення та натисніть «Гроші надіслано». Організатор перевіряє переказ, і квиток приходить на пошту.

Сайт ніколи не просить номер вашої картки, термін дії чи CVV. Якщо хтось питає їх від нашого імені, це шахраї.

## Просування подій
Організатор може замовити місце на головній сторінці або вгорі каталогу. Такі події позначені словом «Реклама». Просування починається після підтвердження оплати й діє вказану кількість днів.

## Скасування реєстрації
Скасувати участь можна у своєму кабінеті до початку події. Ваше місце одразу отримає наступна людина з черги.

## Повернення коштів
Кошти повертає організатор за умовами, вказаними на сторінці події. Якщо подію скасовано, ми надішлемо вам листа, а щодо повернення зверніться до організатора: його контакти є на сторінці події.

## Коли ви отримаєте квиток
Безкоштовний квиток із QR-кодом з’являється в кабінеті одразу, платний після підтвердження оплати. Лист зазвичай надходить за кілька хвилин. Якщо його немає, перевірте папку «Спам».` },
    en: { title: 'Payment and terms of attendance', description: 'How to pay for a ticketed event, cancel a registration and get a refund.', h1: 'Payment and terms',
      body: `## What the site costs
Finding events, registering and creating events are free.

## Paying for a ticketed event
If an event has a fee, the price is on its page. After you register we hold your place for 24 hours and show the card to transfer the money to. Put the order number in the payment note and press “I’ve paid”. The organiser checks the transfer and your ticket arrives by email.

The site never asks for your card number, expiry date or CVV. Anyone asking for them in our name is a scammer.

## Promoting events
Organisers can order a spot on the home page or at the top of the listings. These events are labelled “Ad”. Promotion starts once payment is confirmed and runs for the stated number of days.

## Cancelling
You can cancel in your account until the event starts. The next person on the waitlist gets your place straight away.

## Refunds
Refunds come from the organiser, on the terms given on the event page. If an event is cancelled we’ll email you, and you should contact the organiser about a refund using the details on the event page.

## When you’ll get your ticket
A free ticket with a QR code appears in your account straight away, and a paid one once payment is confirmed. The email usually arrives within a few minutes. If it doesn’t, check your spam folder.` },
  },
  privacy: {
    uk: { title: 'Політика конфіденційності', description: 'Які дані ми збираємо, навіщо вони потрібні та як їх видалити.', h1: 'Політика конфіденційності',
      body: `## Які дані ми зберігаємо
- Ім’я та адресу пошти, які ви вказали під час реєстрації або передали через Google чи Facebook.
- Ваші реєстрації на події, збережені події та відмітки про вхід.
- Обрані в профілі теми, місто й підписки на організаторів.
- Для організаторів: номер картки для переказів, якщо ви його вказали.
- Повідомлення з форми зворотного зв’язку й коментарі в блозі.

Пароль зберігається лише у вигляді хешу, тож прочитати його ми не можемо.

## Хто їх бачить
Організатор події бачить ім’я та пошту людей, які на неї зареєструвалися, та імена гостей у замовленні. Помічники на вході бачать лише ім’я на квитку. Картку організатора бачить тільки той, хто оформив платне замовлення. Іншим людям ці дані недоступні. Ми не продаємо дані й не передаємо їх для реклами.

## Файли cookie
Сайт використовує лише необхідні cookie: для входу в акаунт і для запам’ятовування мови. Рекламних cookie та сторонньої аналітики немає. Ми самі рахуємо загальну кількість відвідувань і записів за день, без прив’язки до людини. Мапа Google та відео з YouTube чи Vimeo завантажуються тільки після натискання кнопки.

## Як змінити або видалити дані
Ім’я, мову, теми й листи можна змінити в кабінеті. Там само можна видалити акаунт разом із даними. Відписатися від листів можна за посиланням унизу кожного з них.` },
    en: { title: 'Privacy policy', description: 'What data we collect, why we need it and how to have it deleted.', h1: 'Privacy policy',
      body: `## What we store
- Your name and email address, given at sign-up or passed on by Google or Facebook.
- Your event registrations, saved events and check-ins.
- Topics, city and organisers you follow, if you choose them.
- For organisers: the card number for transfers, if you add one.
- Messages from the contact form and blog comments.

Passwords are stored only as a hash, so we cannot read them.

## Who can see it
An event’s organiser sees the names and email addresses of people registered for it, and the names of guests in the order. Door helpers see only the name on a ticket. An organiser’s card is shown only to people with a paid order. Nobody else does. We don’t sell data or share it for advertising.

## Cookies
The site uses only necessary cookies: to keep you signed in and to remember your language. There are no advertising cookies or third-party analytics. We count total visits and registrations per day ourselves, without linking them to anyone. Google Maps and YouTube or Vimeo videos load only after you press a button.

## Changing or deleting your data
You can change your name, language, topics and emails in your account, and delete the account with its data there too. Every email we send you by choice has an unsubscribe link at the bottom.` },
  },
  terms: {
    uk: { title: 'Умови використання', description: 'Правила для учасників та організаторів подій.', h1: 'Умови використання',
      body: `## Для всіх
Користуючись сайтом, ви погоджуєтеся вказувати правдиві дані, не створювати фальшивих реєстрацій і поважати інших учасників. Акаунти, що порушують ці правила, можуть бути заблоковані.

## Для організаторів
- Публікуйте лише події, які справді плануєте провести.
- Вказуйте точні час, місце, ціну та умови участі.
- Повідомляйте учасників про зміни, а якщо подія не відбудеться, скасовуйте її на сайті.
- Використовуйте контакти учасників тільки для організації події.

Кожна подія проходить перевірку до публікації. Ми можемо відхилити або зняти подію, яка порушує закон чи ці правила.

## Відповідальність
За проведення події, безпеку на ній і повернення коштів відповідає організатор. Сайт надає інструмент для публікації та реєстрації.` },
    en: { title: 'Terms of use', description: 'Rules for people attending and organising events.', h1: 'Terms of use',
      body: `## For everyone
By using the site you agree to give accurate details, not to make fake registrations and to respect other people. Accounts that break these rules may be blocked.

## For organisers
- Publish only events you really plan to hold.
- Give the exact time, place, price and terms of attendance.
- Tell people about changes, and cancel the event on the site if it won’t go ahead.
- Use attendees’ contact details only to run the event.

Every event is checked before it’s published. We may reject or take down an event that breaks the law or these rules.

## Responsibility
The organiser is responsible for running the event, for safety at it and for refunds. The site provides the tools for publishing and registration.` },
  },
};

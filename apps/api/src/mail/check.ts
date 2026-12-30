import { config } from '../config.js';
import { createTransport } from './mail.service.js';

/** npm run mail:test -- you@example.com: чи приймає поштовий сервіс наші налаштування. */
const to = process.argv[2];
const transport = createTransport();
if (!to?.includes('@')) {
  console.error('Використання: npm run mail:test -- you@example.com');
  process.exitCode = 1;
} else if (!transport) {
  console.error('Пошту не налаштовано. Заповніть SMTP_USER і SMTP_PASSWORD у .env.');
  process.exitCode = 1;
} else {
  try {
    await transport.sendMail({ from: config.smtp.from, to, subject: 'Bright City: пошта працює', text: 'Якщо ви бачите цей лист, сайт може надсилати квитки, нагадування та підтвердження пошти.' });
    console.log(`Лист надіслано на ${to}. Якщо його немає у вхідних, перевірте «Спам».`);
  } catch (error) {
    const { code, message } = error as Error & { code?: string };
    const hint = code === 'EAUTH' ? 'Сервіс не прийняв логін або пароль. Для Gmail потрібен пароль застосунку з https://myaccount.google.com/apppasswords, а не звичайний.'
      : ['ESOCKET', 'ECONNECTION', 'ETIMEDOUT', 'EDNS'].includes(code ?? '') ? 'Немає з’єднання. Перевірте SMTP_HOST і SMTP_PORT, а також чи не блокує їх антивірус або провайдер.' : 'Сервіс відхилив лист.';
    console.error(`${hint}\n${message}`);
    process.exitCode = 1;
  }
  transport.close();
}

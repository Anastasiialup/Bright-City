import { ForgotForm } from '@/components/auth-forms';
import { Captcha } from '@/components/captcha';
import { privateMetadata } from '@/lib/private-page';

export const generateMetadata = () => privateMetadata('auth', 'forgotTitle');
export default function Page() { return <ForgotForm captcha={<Captcha />} />; }

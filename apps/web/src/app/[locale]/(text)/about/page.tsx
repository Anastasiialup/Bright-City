import { textPage } from '@/components/text-page';

const page = textPage('about');
export const generateMetadata = page.generateMetadata;
export default page.Page;

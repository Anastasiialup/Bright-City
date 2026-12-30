const INITIAL: Record<string, string> = { є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' };
const MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i',
  ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
  ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia',
};

/** Транслітерація за постановою КМУ № 55 і нижній регістр з дефісами. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’ʼ`"«»]/g, '')
    .replace(/зг/g, 'zgh')
    .replace(/(^|[^а-яіїєґ])([єїйюя])/g, (_, before: string, letter: string) => before + INITIAL[letter])
    .replace(/[а-яіїєґ]/g, (letter) => MAP[letter] ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

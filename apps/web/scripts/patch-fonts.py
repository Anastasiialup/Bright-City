"""Sofia Sans за замовчуванням малює болгарські форми кириличних літер.
Скрипт робить типовими звичні українські форми (вони вже є у шрифті) і збирає TTF для картинок соцмереж.
Потрібно: pip install fonttools brotli. Запуск з apps/web: python scripts/patch-fonts.py <тека з оригінальними woff2>"""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

source, out = Path(sys.argv[1]), Path('src/fonts')

def patch(font):
    gsub = font['GSUB'].table
    script = next(s for s in gsub.ScriptList.ScriptRecord if s.ScriptTag == 'cyrl').Script
    lang = next(l for l in script.LangSysRecord if l.LangSysTag == 'RUS ').LangSys
    swap = {}
    for index in lang.FeatureIndex:
        record = gsub.FeatureList.FeatureRecord[index]
        if record.FeatureTag == 'locl':
            for lookup in record.Feature.LookupListIndex:
                for sub in gsub.LookupList.Lookup[lookup].SubTable:
                    swap.update(getattr(sub, 'ExtSubTable', sub).mapping)
    for table in font['cmap'].tables:
        for code, glyph in table.cmap.items():
            table.cmap[code] = swap.get(glyph, glyph)
    for name in font['name'].names:
        if name.nameID in (1, 4, 16):
            name.string = str(name).replace('Sofia Sans', 'Bright City Sans')
    return font, len(swap)

for family in ('sofia-sans', 'sofia-sans-extra-condensed'):
    for subset in ('cyrillic', 'latin'):
        file = f'{family}-{subset}-wght-normal.woff2'
        font, count = patch(TTFont(source / file)) if subset == 'cyrillic' else (TTFont(source / file), 0)
        font.save(out / file)
        print(file, 'замінено літер:', count)
        if family.endswith('condensed'):
            static = instantiateVariableFont(TTFont(out / file), {'wght': 800})
            static.flavor = None
            static.save(out / f'og-{subset}.ttf')

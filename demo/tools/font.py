# Cuts the signs' font down to the characters that are on them: python3 tools/font.py NotoSansJP_700Bold.ttf
# The font is Google's Noto Sans JP at weight 700 (npm: @expo-google-fonts/noto-sans-jp has it as one file), and this needs fonttools and brotli.
import re, sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont

here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')
old = set(TTFont(os.path.join(here, 'jp.woff2')).getBestCmap())
used = {ord(c) for f in glob.glob(os.path.join(here, '*.js')) if not f.endswith('lang.js') for c in open(f, encoding='utf8').read() if re.match(r'[　-ヿ一-鿿＀-￯]', c)}
font = TTFont(sys.argv[1])
have = set(font.getBestCmap())
print('new:', ''.join(chr(c) for c in sorted((used & have) - old)) or 'none')
o = subset.Options(flavor='woff2', layout_features=[], hinting=False, desubroutinize=True, notdef_outline=True)
s = subset.Subsetter(o)
s.populate(unicodes=sorted((old | used) & have))
s.subset(font)
subset.save_font(font, os.path.join(here, 'jp.woff2'), o)
print(len((old | used) & have), 'characters,', os.path.getsize(os.path.join(here, 'jp.woff2')), 'bytes')

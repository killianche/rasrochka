# Статические woff2 Inter 400/500/600/700 для веб-версии приложения покупателя
# (public/fonts): из переменного Inter (@fontsource-variable/inter, SIL OFL 1.1)
# — латиница, кириллица, «Ӏ», знак ₽. Запуск из корня репозитория:
#   python3 apps/client/scripts/build-web-fonts.py
import os
import tempfile

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SRC = "apps/web/node_modules/@fontsource-variable/inter/files"
OUT = "apps/client/public/fonts"
PARTS = ["latin", "cyrillic", "latin-ext", "cyrillic-ext"]
WEIGHTS = [
    (400, "Inter_400Regular"),
    (500, "Inter_500Medium"),
    (600, "Inter_600SemiBold"),
    (700, "Inter_700Bold"),
]


def span(a, b):
    return list(range(a, b + 1))


UNICODES = (
    span(0x20, 0x7E)
    + span(0xA0, 0xFF)
    + span(0x400, 0x45F)
    + [0x490, 0x491, 0x4B0, 0x4B1, 0x4C0, 0x4CF, 0x2009, 0x2013, 0x2014, 0x2018, 0x2019]
    + [0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2039, 0x203A, 0x202F, 0x20BD, 0x2116]
    + [0x2190, 0x2192, 0x2212]
)

tmp = tempfile.mkdtemp()
for weight, name in WEIGHTS:
    parts = []
    for part in PARTS:
        font = instancer.instantiateVariableFont(
            TTFont(f"{SRC}/inter-{part}-wght-normal.woff2"), {"wght": weight}
        )
        options = subset.Options()
        options.layout_features = ["*"]
        sub = subset.Subsetter(options)
        sub.populate(unicodes=UNICODES)
        sub.subset(font)
        font.flavor = None
        path = os.path.join(tmp, f"{name}-{part}.ttf")
        font.save(path)
        parts.append(path)
    merged = Merger().merge(parts)
    merged.flavor = "woff2"
    merged.save(f"{OUT}/{name}.woff2")
    print(name, os.path.getsize(f"{OUT}/{name}.woff2"))

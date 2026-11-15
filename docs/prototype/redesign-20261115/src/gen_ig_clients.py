# Builds src/instagram/3-clients.html from _3-clients.tpl and the client list below
T = [
 ("Хава Аушева", "Холодильник Samsung, 617 л", "p-fridge", "132 949", "wait", "ждёт подтверждения", 0, "mint", True),
 ("Зарема Е.", "iPhone 15", "p-phone", "45 000", "late", "40 дн", .5, "lav", False),
 ("Магомед Б.", "Холодильник Bosch", "p-fridge", "20 200", "late", "20 дн", .6, "mint", False),
 ("Хасан Я.", "Galaxy S24", "p-phone", "75 590", "", "след. 15 дек", .05, "lav", False),
 ("Беслан Ц.", "Холодильник Samsung", "p-fridge", "12 000", "late", "10 дн", .45, "mint", False),
 ("Руслан Г.", "Ноутбук ASUS", "p-laptop", "10 070", "", "след. 22 ноя", .8, "sky", False),
 ("Лейла М.", "Диван «Милан»", "p-sofa", "38 400", "", "след. 20 ноя", .35, "sand", False),
 ("Хадижат К.", "Пылесос Dyson", "p-vacuum", "3 900", "late", "15 дн", .85, "sky", False),
 ("Ольга С.", "Стиральная LG", "p-washer", "27 300", "", "след. 1 дек", .4, "sky", False),
 ("Фатима П.", "Пылесос Samsung", "p-vacuum", "2 200", "late", "10 дн", .9, "sky", False),
 ("Ислам Дзейтов", "iPhone 16 Pro, 256 ГБ", "p-phone", "60 600", "today", "сегодня 20 200 ₽", .5, "lav", True),
 ("Андрей П.", "Телевизор Samsung 65″", "p-tv", "54 000", "", "след. 3 дек", .25, "sky", False),
 ("Ахмед Г.", "Плита Gorenje", "p-stove", "18 900", "", "след. 28 ноя", .3, "sand", False),
 ("Ирина В.", "iPhone 15", "p-phone", "33 000", "", "след. 5 дек", .55, "lav", False),
 ("Тимур Д.", "Кондиционер Haier", "p-ac", "8 400", "done", "оплатил", .9, "mint", False),
]
out = []
for i,(n,p,ic,a,st,lbl,sh,cat,big) in enumerate(T):
    cls = f"tile {cat} {st}" + (" big" if big else "")
    style = ' style="grid-column: 2 / span 2; grid-row: span 2"' if (big and i>0) else ''
    pill = f'<span class="pill">{lbl}</span>' if st else ''
    when = '' if st else f'<span class="nx">{lbl}</span>'
    prod = f'<span class="prod">{p}</span>' if big else ''
    out.append(f'''<a class="{cls}" href="4-contract.html"{style}>
  <svg class="p"><use href="#{ic}"/></svg>{pill}
  <span class="foot">{prod}<b>{n}</b><strong>{a} ₽</strong>{when}</span>
  <i class="bar"><i style="width:{int(sh*100)}%"></i></i>
</a>''')
d='/tmp/redesign-tools/src/instagram/'
s = open(d+'_3-clients.tpl').read().replace('<!--TILES-->', '\n'.join(out))
open(d+'3-clients.html','w').write(s)
print('ok')

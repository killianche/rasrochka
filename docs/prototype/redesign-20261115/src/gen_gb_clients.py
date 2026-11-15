# Builds src/grossbuch/3-clients.html (alphabetical account book) from _3-clients.tpl
C = [
 ("Албакова Мадина", "Диван угловой «Барселона»", "61 500", "след. 15 дек", ""),
 ("Аушева Хава", "Холодильник Samsung Side-by-Side", "132 949", "ждёт подтверждения", "wait"),
 ("Барахоев Магомед", "Холодильник Bosch", "20 200", "долг 20 дней", "debt"),
 ("Волкова Ирина", "iPhone 15", "33 000", "след. 5 дек", ""),
 ("Галаев Руслан", "Ноутбук ASUS", "10 070", "след. 22 ноя", ""),
 ("Гандалоев Ахмед", "Плита Gorenje", "18 900", "сегодня 4 000 ₽", "today"),
 ("Дзауров Тимур", "Кондиционер Haier", "8 400", "заплатил сегодня", ""),
 ("Дзейтов Ислам", "iPhone 16 Pro", "60 600", "сегодня 9 800 ₽", "today"),
 ("Евлоева Зарема", "iPhone 15", "45 000", "долг 40 дней", "debt hard"),
 ("Костоева Хадижат", "Пылесос Dyson", "3 900", "долг 15 дней", "debt"),
 ("Котова Марина", "iPhone 15, 256 ГБ", "71 990", "след. 13 дек", ""),
 ("Мальсагова Лейла", "Диван «Милан»", "38 400", "сегодня 6 400 ₽", "today"),
 ("Оздоев Аслан", "Диван «Честер»", "48 000", "след. 14 дек", ""),
 ("Петров Андрей", "Телевизор Samsung 65″", "54 000", "след. 3 дек", ""),
 ("Плиева Фатима", "Пылесос Samsung", "2 200", "долг 10 дней", "debt"),
 ("Смирнова Ольга", "Стиральная машина LG", "27 300", "след. 1 дек", ""),
 ("Хамхоева Аза", "Ноутбук Lenovo", "36 000", "первый платёж 11 дек", ""),
 ("Хашагульгов Мурад", "Стиральная машина Bosch", "24 500", "след. 28 ноя", ""),
 ("Цечоев Беслан", "Холодильник Samsung RB33", "12 000", "долг 10 дней", "debt hard"),
 ("Чахкиев Адам", "Телевизор Xiaomi 50″", "41 200", "след. 9 дек", ""),
 ("Яндиев Хасан", "Galaxy S24", "75 590", "след. 15 дек", ""),
 ("Яндиев Хасан", "Стиральная машина Indesit", "22 190", "след. 15 дек", ""),
]
rows=[]; last=None; n=0
for nm,pr,a,nx,st in C:
    L = nm[0]
    n+=1
    first = L != last; last = L
    cls = 'row' + (' debt' if 'debt' in st else '')
    hard = ' <span class="hard">тяжело</span>' if 'hard' in st else ''
    smallcls = ' class="today"' if st=='today' else (' class="wait"' if st=='wait' else '')
    rows.append(f'<a class="{cls}" href="4-contract.html">{('<span class="no L" id="l-'+L+'">'+L+'</span>') if first else ''}<div class="body"><div class="nm">{nm}{hard}</div><div class="sub">{pr}</div></div><div class="amt">{a} ₽<small{smallcls}>{nx}</small></div></a>')
letters = sorted(set(c[0][0] for c in C), key=lambda x: 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ'.index(x))
idx = ''.join(f'<a href="#l-{l}"' + (' class="on"' if i==0 else '') + f'>{l}</a>' for i,l in enumerate(letters))
d='/tmp/redesign-tools/src/grossbuch/'
s=open(d+'_3-clients.tpl').read().replace('<!--ROWS-->','\n'.join(rows)).replace('<!--INDEX-->',idx)
open(d+'3-clients.html','w').write(s); print('ok', n)

# Обзор пяти экранов в один PNG (масштаб 1:1 к CSS-пикселям).
from PIL import Image, ImageDraw, ImageFont
names=['1-today','2-applications','3-clients','4-contract','5-more']
titles=['Сегодня','Заявки','Клиенты','Договор Т-000017','Ещё']
ims=[Image.open(f'/tmp/redesign-out5/ledger/{n}.png').convert('RGB') for n in names]
ims=[im.resize((390,round(im.size[1]*390/im.size[0])),Image.LANCZOS) for im in ims]
gap,pad,head=32,40,116
W=pad*2+390*5+gap*4; H=head+max(i.size[1] for i in ims)+pad
out=Image.new('RGB',(W,H),(236,241,246))
d=ImageDraw.Draw(out)
f1=ImageFont.truetype('/root/.fonts/Onest-VF.ttf',30); f2=ImageFont.truetype('/root/.fonts/Onest-VF.ttf',18)
d.text((pad,26),'Ведомость (Ledger) — кабинет магазина, 5 экранов',fill=(14,28,44),font=f1)
for i,(im,t) in enumerate(zip(ims,titles)):
    x=pad+i*(390+gap)
    d.text((x,head-28),t,fill=(77,93,113),font=f2)
    d.rectangle((x-1,head-1,x+390,head+im.size[1]),outline=(220,226,234))
    out.paste(im,(x,head))
out.save('/tmp/redesign-out5/ledger-overview.png',optimize=True)
print(out.size)

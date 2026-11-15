# Обзор: пять экранов рядом в один PNG.
from PIL import Image, ImageDraw, ImageFont
OUT='/tmp/redesign-out5/bizbank'
names=[('1-today','Сегодня'),('2-applications','Заявки'),('3-clients','Клиенты'),('4-contract','Договор Т-000017'),('5-more','Ещё')]
ims=[Image.open(f'{OUT}/{n}.png').convert('RGB') for n,_ in names]
W=780; gap=60; pad=80; top=220
H=max(i.size[1] for i in ims)
canvas=Image.new('RGB',(pad*2+W*5+gap*4, top+H+pad),'#E4E9EF')
d=ImageDraw.Draw(canvas)
f1=ImageFont.truetype('/root/.fonts/Onest-VF.ttf',64); f1.set_variation_by_axes([700])
f2=ImageFont.truetype('/root/.fonts/Onest-VF.ttf',36); f2.set_variation_by_axes([600])
d.text((pad,60),'«Бизнес-счёт» — кабинет магазина «Рассрочка»',font=f1,fill='#0E1A2B')
for k,(im,(n,lab)) in enumerate(zip(ims,names)):
    x=pad+k*(W+gap)
    d.text((x+4,top-60),lab,font=f2,fill='#465466')
    mask=Image.new('L',im.size,0); ImageDraw.Draw(mask).rounded_rectangle((0,0,im.size[0]-1,im.size[1]-1),radius=48,fill=255)
    canvas.paste(im,(x,top),mask)
canvas.thumbnail((canvas.size[0]//2*1, canvas.size[1]//2*1)) if canvas.size[1]>6000 else None
canvas.save('/tmp/redesign-out5/bizbank-overview.png',optimize=True)
print(canvas.size)

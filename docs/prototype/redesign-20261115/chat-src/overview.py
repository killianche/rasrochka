# Обзор: 5 экранов в ряд, ширина 4000 px
from PIL import Image, ImageDraw, ImageFilter
names=['1-today','2-applications','3-clients','4-contract','5-more']
W,G,M=720,60,80
ims=[Image.open(f'/tmp/redesign-out2/chat/{n}.png').convert('RGB') for n in names]
ims=[im.resize((W,round(im.size[1]*W/im.size[0])),Image.LANCZOS) for im in ims]
H=max(i.size[1] for i in ims)+2*M
canvas=Image.new('RGB',(5*W+4*G+2*M,H),(217,211,198))
for k,im in enumerate(ims):
    x=M+k*(W+G); y=M
    sh=Image.new('L',canvas.size,0); ImageDraw.Draw(sh).rounded_rectangle((x,y+14,x+W,y+im.size[1]+14),48,fill=70)
    sh=sh.filter(ImageFilter.GaussianBlur(24)); canvas.paste((150,140,120),(0,0),sh)
    mask=Image.new('L',im.size,0); ImageDraw.Draw(mask).rounded_rectangle((0,0,W-1,im.size[1]-1),48,fill=255)
    canvas.paste(im,(x,y),mask)
canvas.save('/tmp/redesign-out2/chat-overview.png',optimize=True)
print(canvas.size)

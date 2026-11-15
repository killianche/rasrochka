from PIL import Image
fs=['1-today','2-applications','3-clients','4-contract','5-more']
ims=[Image.open(f'/tmp/redesign-out2/poster/{f}.png').convert('RGB') for f in fs]
gap=20; W=sum(i.width for i in ims)+gap*(len(ims)-1); H=max(i.height for i in ims)
c=Image.new('RGB',(W,H),(207,206,200)); x=0
for i in ims: c.paste(i,(x,0)); x+=i.width+gap
c.save('/tmp/redesign-out2/poster-overview.png'); print(c.size)

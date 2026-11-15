# Нарезка PNG на куски для просмотра глазами.
import sys,glob,os
from PIL import Image
os.makedirs('/tmp/redesign-tools5/ledger/view',exist_ok=True)
for f in sys.argv[1:]:
    im=Image.open(f);n=os.path.basename(f)[:-4];h=im.size[1];y=0;i=0
    while y<h:
        im.crop((0,y,780,min(h,y+1400))).convert('RGB').save(f'/tmp/redesign-tools5/ledger/view/{n}-{i}.jpg',quality=82);y+=1400;i+=1
    print(n,i)

import sys
from PIL import Image
im=Image.open(sys.argv[1]); h=im.size[1]; n=int(sys.argv[2]) if len(sys.argv)>2 else 2
step=-(-h//n)
for k in range(n):
    im.crop((0,k*step,780,min(h,(k+1)*step))).save(f'/tmp/redesign-tools2/chat/view{k}.png')

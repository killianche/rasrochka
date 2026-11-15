# Usage: python3 overview.py <style> ; joins 5 PNGs in a row, max width 4000
import sys
from PIL import Image
style = sys.argv[1]
names = ['1-today', '2-applications', '3-clients', '4-contract', '5-more']
ims = [Image.open(f'/tmp/redesign-out/{style}/{n}.png').convert('RGB') for n in names]
gap, pad = 60, 80
w = ims[0].width
H = max(i.height for i in ims)
W = pad * 2 + w * 5 + gap * 4
bg = tuple(int(x) for x in sys.argv[2].split(',')) if len(sys.argv) > 2 else (236, 236, 236)
canvas = Image.new('RGB', (W, H + pad * 2), bg)
x = pad
for im in ims:
    canvas.paste(im, (x, pad)); x += w + gap
if canvas.width > 4000:
    r = 4000 / canvas.width
    canvas = canvas.resize((4000, int(canvas.height * r)), Image.LANCZOS)
canvas.save(f'/tmp/redesign-out/{style}-overview.png', optimize=True)
print(canvas.size)

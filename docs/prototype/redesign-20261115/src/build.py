# Usage: python3 build.py <style> : inject sprite into src pages, copy css, write to /tmp/redesign-out/<style>/
import sys, shutil, glob, os, re
def nb(html):
    # keep money on one line: 114 303 ₽ -> 114\u00a0303\u00a0₽ (text nodes only)
    def fix(m):
        t = m.group(0)
        t = re.sub(r'(?<=\d) (?=\d{3}(?!\d))', '\u00a0', t)
        t = re.sub(r' (?=₽)', '\u00a0', t)
        t = re.sub(r'(?<=\d) (?=(дн|мес|млн|тыс|из)\b)', '\u00a0', t)
        return t
    return re.sub(r'>[^<]+<', fix, html)
style = sys.argv[1]
sprite = open('/tmp/redesign-tools/sprite.svg').read()
src = f'/tmp/redesign-tools/src/{style}'
out = f'/tmp/redesign-out/{style}'
os.makedirs(out, exist_ok=True)
for f in glob.glob(src + '/*'):
    name = os.path.basename(f)
    if name.startswith('_'):
        continue
    if name.endswith('.html'):
        s = open(f).read().replace('<!--SPRITE-->', sprite)
        st = os.path.join(src, '_status.txt')
        if os.path.exists(st):
            s = s.replace('<!--STATUS-->', open(st).read())
        tb = os.path.join(src, '_tabs.txt')
        m = re.search(r'<!--TABS:(\d)-->', s)
        if m and os.path.exists(tb):
            t = open(tb).read().replace(f'data-t="{m.group(1)}"', 'class="on" aria-current="page"')
            s = s.replace(m.group(0), t)
        open(os.path.join(out, name), 'w').write(nb(s))
    else:
        shutil.copy(f, out)
print('built', style)

"""Split the pandoc HTML of Mathematics.docx into a website content.json + media."""
import json, re, os, sys
from bs4 import BeautifulSoup
from PIL import Image

SRC = sys.argv[1]          # pandoc html
MEDIA_IN = sys.argv[2]     # folder with extracted media
OUT = sys.argv[3]          # site folder
os.makedirs(os.path.join(OUT, 'media'), exist_ok=True)

soup = BeautifulSoup(open(SRC, encoding='utf-8').read(), 'html.parser')
els = [e for e in soup.children if getattr(e, 'name', None)]

# ---- front matter: title + table of contents (short titles) ----
first_h1 = next(i for i, e in enumerate(els) if e.name == 'h1')
front = els[:first_h1]
site_title = front[0].get_text(strip=True)
toc = []
for e in front:
    a = e.find('a')
    if a and a.get('href', '').startswith('#'):
        span = a.find('span')
        if span: span.extract()          # page number
        toc.append((a['href'][1:], a.decode_contents().strip()))
toc_map = dict(toc)
leftover = [e for e in front[1:] if not (e.find('a') and e.find('a').get('href', '').startswith('#'))]
assert [e.get_text(strip=True) for e in leftover] == ['Contents'], leftover

# ---- images: compress, keep the exact Word rendering (fonts baked in) ----
img_count = 0
def fix_img(img):
    global img_count
    src = img['src']
    name = os.path.basename(src)
    stem = os.path.splitext(name)[0]
    out_name = stem + '.webp'
    dst = os.path.join(OUT, 'media', out_name)
    if not os.path.exists(dst):
        im = Image.open(os.path.join(MEDIA_IN, name))
        im = im.convert('RGBA') if im.mode in ('P', 'LA', 'RGBA') else im.convert('RGB')
        if im.width > 1800:
            im = im.resize((1800, round(im.height * 1800 / im.width)), Image.LANCZOS)
        im.save(dst, 'WEBP', quality=88, method=6)
    img['src'] = 'media/' + out_name
    w = re.search(r'width:\s*([\d.]+)in', img.get('style', ''))
    if w:
        img['data-w'] = w.group(1)       # width in inches from Word
    if img.has_attr('style'): del img['style']
    img['loading'] = 'lazy'
    img_count += 1

for img in soup.find_all('img'):
    fix_img(img)

# MathML: drop the TeX annotation (never displayed) and unwrap <semantics>,
# so the stored markup survives the editor's sanitizer unchanged.
for a in soup.find_all('annotation'): a.decompose()
for s in soup.find_all('semantics'): s.unwrap()
for m in soup.find_all('math'):
    if m.has_attr('xmlns'): del m['xmlns']

# ---- split into chapters / sections ----
chapters = []
cur = None; sec = None
def inner(e): return e.decode_contents().strip()

for e in els[first_h1:]:
    if e.name == 'h1':
        cid = 'c%d' % len(chapters)
        title = inner(e)
        cur = {'id': cid, 'title': title, 'short': toc_map.get(e.get('id'), title),
               'intro': '', 'sections': []}
        chapters.append(cur); sec = None
    elif e.name == 'h2':
        n = len(cur['sections']) + 1
        sec = {'id': '%s-s%d' % (cur['id'], n), 'title': inner(e),
               'short': toc_map.get(e.get('id'), inner(e)), 'html': ''}
        cur['sections'].append(sec)
    else:
        if e.name == 'h3' and e.has_attr('id'): del e['id']
        if sec: sec['html'] += str(e) + '\n'
        else: cur['intro'] += str(e) + '\n'

# every TOC entry must map to a heading
heads = {h.get('id') for h in soup.find_all(['h1', 'h2'])}
missing = [t for t in toc_map if t not in heads]
assert not missing, missing

data = {'site': {'title': site_title, 'tagline': 'Know Mathematics, know yourself',
                 'author': 'Muhammad Rakib'}, 'chapters': chapters}
json.dump(data, open(os.path.join(OUT, 'content.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('chapters', len(chapters), 'sections', sum(len(c['sections']) for c in chapters), 'images', img_count)

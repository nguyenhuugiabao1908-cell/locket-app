# ghep.py <thư mục ảnh> <ra.jpg> [cao] [mẫu tên]
import glob, os, sys
from PIL import Image, ImageDraw
files = sorted(f for f in glob.glob(sys.argv[1] + '/*.png') if len(sys.argv) < 5 or any(p in f for p in sys.argv[4].split(',')))
high = int(sys.argv[3]) if len(sys.argv) > 3 else 620
pics = []
for f in files:
    im = Image.open(f).convert('RGB'); im = im.resize((round(im.width * high / im.height), high), Image.LANCZOS); ImageDraw.Draw(im).text((8, 2), os.path.basename(f)[:-4], fill=(255, 60, 60)); pics.append(im)
if pics:
    n = 8; w = max(p.width for p in pics); rows = (len(pics) + n - 1) // n
    sheet = Image.new('RGB', (w * min(n, len(pics)), high * rows))
    for i, p in enumerate(pics): sheet.paste(p, (i % n * w, i // n * high))
    sheet.save(sys.argv[2], quality=62); print(sheet.size, len(pics))

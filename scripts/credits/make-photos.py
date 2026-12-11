#!/usr/bin/env python3
# 從 ~/Pictures/history 產生製作名單用的照片: 依拍攝時間排序, 長邊 1600, 去掉 EXIF (含 GPS)
# 用法 (在 dashboard 目錄): python3 scripts/credits/make-photos.py .
# 照片會 commit 進 repo, 只放 corning_7m / corning_502 分支
import os, sys, json, glob, datetime
from PIL import Image, ImageOps
SRC = os.path.expanduser('~/Pictures/history')
dash = sys.argv[1]
out_dir = f'{dash}/public/credits'
manifest = f'{dash}/src/components/CreditsRoll/photos.json'
# 沒有拍攝時間的照片: 手動給排序用的時間; caption None = 不顯示日期
MANUAL = {
    'IMG_4240.jpg': ('2024-03-16', None),
    'image (1).png': ('2026-11-01', None),
}
FINALE = ('image.png', '2026.12.11')  # 今天的現場合照當結尾
items = []
for f in sorted(os.listdir(SRC)):
    p = f'{SRC}/{f}'
    if not f.lower().endswith(('.jpg', '.jpeg', '.png')) or f == FINALE[0]:
        continue
    im = Image.open(p)
    dt = im.getexif().get(306)
    if dt:
        d = datetime.datetime.strptime(dt, '%Y:%m:%d %H:%M:%S')
        items.append((d, f, d.strftime('%Y.%m')))
    elif f in MANUAL:
        items.append((datetime.datetime.fromisoformat(MANUAL[f][0]), f, MANUAL[f][1]))
    else:
        print('沒有拍攝時間, 放最後:', f)
        items.append((datetime.datetime(2099, 1, 1), f, None))
items.sort()
items.append((None, FINALE[0], FINALE[1]))
for old in glob.glob(f'{out_dir}/*.jpg'):
    os.remove(old)
os.makedirs(out_dir, exist_ok=True)
out = []
for i, (_, f, cap) in enumerate(items, 1):
    im = ImageOps.exif_transpose(Image.open(f'{SRC}/{f}')).convert('RGB')
    im.thumbnail((1600, 1600), Image.LANCZOS)
    name = f'{i:02d}.jpg'
    im.save(f'{out_dir}/{name}', quality=80)
    out.append({'src': f'/credits/{name}', 'caption': cap})
    print(name, f, cap, im.size)
with open(manifest, 'w') as fp:
    json.dump(out, fp, ensure_ascii=False, indent=2)
    fp.write('\n')

/**
 * 把蓋在 3D 畫面上的標籤、資訊面板 (DOM) 照畫面上的樣子畫到影片的畫布上。
 * 錄影只錄得到 WebGL 畫布, 車號、時間、誰在等誰都是 DOM, 不畫上去影片裡就看不到。
 * 只畫底色 (含圓角) 和文字; 不想錄進去的東西放在 root 外面。
 */

type Target = {
  ctx: CanvasRenderingContext2D;
  /** 螢幕座標 -> 影片座標: (螢幕 - left) * toVideo */
  left: number;
  top: number;
  toVideo: number;
  /** CSS 的 px -> 影片的 px (root 有縮放時跟 toVideo 不一樣) */
  scale: number;
};

type Line = { start: number; end: number };
/** 換行的地方要逐字量, 文字、寬度沒變就不重量 */
const lineCache = new WeakMap<Text, { key: string; lines: Line[] }>();

/** 會換行的文字每一行是哪幾個字 */
const linesOf = (node: Text, width: number): Line[] => {
  const key = `${Math.round(width)}|${node.data}`;
  const cached = lineCache.get(node);
  if (cached?.key === key) return cached.lines;
  const range = document.createRange();
  const lines: Line[] = [];
  let start = 0;
  let top: number | null = null;
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const r = range.getClientRects()[0];
    if (!r || !r.width) continue;
    if (top !== null && Math.abs(r.top - top) > r.height / 2) {
      lines.push({ start, end: i });
      start = i;
    }
    top = r.top;
  }
  lines.push({ start, end: node.length });
  lineCache.set(node, { key, lines });
  return lines;
};

const paintText = (t: Target, node: Text, cs: CSSStyleDeclaration) => {
  if (!node.data.trim()) return;
  const range = document.createRange();
  range.selectNodeContents(node);
  const rects = range.getClientRects();
  if (!rects.length) return;
  t.ctx.fillStyle = cs.color;
  t.ctx.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * t.scale}px ${cs.fontFamily}`;
  t.ctx.textBaseline = "middle";
  const lines = rects.length > 1 ? linesOf(node, range.getBoundingClientRect().width / t.toVideo) : [{ start: 0, end: node.length }];
  lines.forEach((l, i) => {
    const r = rects[Math.min(i, rects.length - 1)];
    t.ctx.fillText(node.data.slice(l.start, l.end).trim(), (r.left - t.left) * t.toVideo, (r.top + r.height / 2 - t.top) * t.toVideo);
  });
};

const isClear = (color: string) => color === "transparent" || /^rgba\(.*,\s*0\)$/.test(color);

const paintBox = (t: Target, el: Element, cs: CSSStyleDeclaration) => {
  if (isClear(cs.backgroundColor)) return;
  const r = el.getBoundingClientRect();
  const w = r.width * t.toVideo;
  const h = r.height * t.toVideo;
  if (!w || !h) return;
  const radius = cs.borderTopLeftRadius.endsWith("%") ? Math.min(w, h) / 2 : parseFloat(cs.borderTopLeftRadius) * t.scale || 0;
  t.ctx.fillStyle = cs.backgroundColor;
  t.ctx.beginPath();
  t.ctx.roundRect((r.left - t.left) * t.toVideo, (r.top - t.top) * t.toVideo, w, h, Math.min(radius, w / 2, h / 2));
  t.ctx.fill();
};

const paintElement = (t: Target, el: Element, opacity: number) => {
  if (el instanceof HTMLCanvasElement || el instanceof SVGElement) return;
  const cs = getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden") return;
  const alpha = opacity * Number(cs.opacity);
  if (!alpha) return;
  t.ctx.globalAlpha = alpha;
  paintBox(t, el, cs);
  // 標籤互相蓋到時, 離鏡頭近的在上面 (drei 用 z-index 排)
  const children = [...el.childNodes].map((node) => ({ node, z: node instanceof HTMLElement ? Number(node.style.zIndex) || 0 : 0 }));
  children.sort((a, b) => a.z - b.z);
  for (const { node } of children) {
    if (node instanceof Text) {
      t.ctx.globalAlpha = alpha;
      paintText(t, node, cs);
    } else if (node instanceof Element) {
      paintElement(t, node, alpha);
    }
  }
};

/** root 裡的標籤、面板畫到 ctx; width: 影片寬 (root 的寬度剛好撐滿) */
export const paintDom = (ctx: CanvasRenderingContext2D, root: HTMLElement, width: number) => {
  const box = root.getBoundingClientRect();
  if (!box.width) return;
  ctx.save();
  paintElement({ ctx, left: box.left, top: box.top, toVideo: width / box.width, scale: width / root.offsetWidth }, root, 1);
  ctx.restore();
};

import type { KutaksharLayout } from './composer';

export interface KutaksharUnit {
  wordIndex: number;
  color: string;
  head: { x1: number; x2: number; y: number; item: KutaksharLayout['items'][number] };
  stems: { x: number; width: number; top: number; bottom: number; foot: boolean }[];
  bodies: KutaksharLayout['items'];
  tailBottom: number;
}

/**
 * One Kutakshar = one unit.
 * Architecture: extract outlines -> mask head/stem -> redraw stems.
 * The unit owns exactly one head, a fixed stem set, masked bodies,
 * and one tail (the final syllable's tail, stems flush with it).
 */
export function buildUnits(layout: KutaksharLayout): KutaksharUnit[] {
  const words = new Map<number, KutaksharLayout['items']>();
  for (const item of layout.items) {
    const list = words.get(item.wordIndex) ?? [];
    list.push(item);
    words.set(item.wordIndex, list);
  }
  return [...words.entries()].map(([wordIndex, items]) => {
    const first = items[0];
    const last = items[items.length - 1];
    const axis = first.xRight - 15;
    const top = first.stemTop;
    const tailBottom = last.baseline + 4;
    const stemCount = Math.max(1, Math.min(3, items.length - 1 || 1));
    const stems = Array.from({ length: stemCount }, (_, i) => ({
      x: axis + i * 20,
      width: 10,
      top: i === 2 ? top + 72 : top + (i === 0 ? 11 : 0),
      bottom: tailBottom,
      foot: i === stemCount - 1,
    }));
    return {
      wordIndex,
      color: first.color,
      head: { x1: first.bbox.x, x2: axis + 30, y: top, item: first },
      stems,
      bodies: items,
      tailBottom,
    };
  });
}

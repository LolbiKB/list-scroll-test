// Upside down, a list grows upwards: a row that opens would lift its own first line. This holds that line where it is.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';

export type Box = { getBoundingClientRect(): { top: number; height: number } };
export type HeldList = {
  scrollToOffset(to: { offset: number; animated: boolean }): void;
  getScrollResponder(): unknown;
};
type Measured = [Box, number][];
/** Everything the list scrolls, as it is now. The list's own report of it comes a moment later. */
const innerOf = (list: HeldList | null) =>
  (list?.getScrollResponder() as { getInnerViewRef?(): Box | null } | null)?.getInnerViewRef?.()?.getBoundingClientRect() ?? null;
const contentOf = (list: HeldList | null) => innerOf(list)?.height ?? 0;

const measure = (boxes: Box[]): Measured => boxes.map((box) => [box, box.getBoundingClientRect().height]);
const growth = (rows: Measured) => rows.reduce((sum, [box, height]) => sum + box.getBoundingClientRect().height - height, 0);

/**
 * Empty room past each end, the last offset the list was put at, and how far that has come. `going`: on its way there.
 * `holding`: it arrived, and iOS was told to hold its place again. A row that joined at once could reach iOS together with
 * that, before it holds anything, and would push the list. `free`: rows may join.
 */
type Place = { newest: number; past: number; offset?: number; stage: 'going' | 'holding' | 'free' };
/**
 * A list finds its place again by the first line it may hold on to, so rows can only join before that line. The newest line
 * of all may be words that stay the newest ("Getting later days"), so it is passed over.
 */
export const firstHeld = 1;
/** Long after a phone has drawn a change, for when the list was already in its place and says nothing. */
const surelyDrawn = 500;

/**
 * Give the list `props`, and `room` as its padding.
 *
 * iOS draws a new layout and obeys scrollToOffset in two steps, and now and then a frame falls between them. So the
 * place also goes with the layout, as `contentOffset`. `maintainVisibleContentPosition` would move the list from there,
 * so it waits until the list says it has arrived, and no row may join until iOS holds the place again (the last of what
 * this returns).
 *
 * `roaming`: the list is on its way to a line, and is put there again whenever rows join. iOS holds nothing meanwhile. Were it
 * told to, React Native would wait for a scroll before it says which rows show, and the new place may be the same offset.
 */
export function useHeldRow(list: RefObject<HeldList | null>, roaming = false) {
  /** Where the list is and how tall it is. Its onScroll and onLayout keep these. */
  const at = useRef({ offset: 0, view: 0 }).current;
  const rows = useRef(new Map<string, { box: Box | null; ref: (box: Box | null) => void }>()).current;
  const before = useRef<{ offset: number; rows: Measured } | null>(null);
  // At either end the list cannot move far enough to hold a line, so it gets that much empty room past its last row.
  const [place, setPlace] = useState<Place>({ newest: 0, past: 0, stage: 'free' });
  const { newest, past, offset, stage } = place;
  const going = stage === 'going';
  // iOS moves only to a contentOffset that differs from the last one it was given, which at first is 0.
  const put = (next: { newest: number; past: number }, to: number) =>
    setPlace({ ...next, offset: to === (offset ?? 0) ? to + 0.01 : to, stage: 'going' });

  // The new heights are read, and the list told, before the change is drawn.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was) return;
    const grown = growth(was.rows);
    const bare = contentOf(list.current) - newest - past;
    const to = was.offset + grown - newest;
    const next = { newest: Math.max(0, -to), past: Math.max(0, to + at.view - Math.max(bare, at.view)) };
    if (grown || next.newest !== newest || next.past !== past) put(next, to + next.newest);
  });
  // The web takes no contentOffset, and Android's is untried.
  useLayoutEffect(() => {
    if (!going || offset === undefined) return;
    list.current?.scrollToOffset({ offset, animated: false });
    at.offset = offset;
  }, [place]);
  const pass = (from: Place['stage'], to: Place['stage']) => setPlace((now) => (now.stage === from ? { ...now, stage: to } : now));
  const arrived = () => pass('going', 'holding');
  useEffect(() => {
    if (stage === 'free') return;
    const late = setTimeout(going ? arrived : () => pass('holding', 'free'), surelyDrawn);
    return () => clearTimeout(late);
  }, [place]);

  // It holds its place again from here on, and rows wait for that as they do after a move.
  useLayoutEffect(() => (roaming ? () => pass('free', 'holding') : undefined), [roaming]);

  const tools = useRef({
    at,
    boxOf: (key: string) => rows.get(key)?.box ?? null,
    /** The same function for a row each time, so a row that did not change is not drawn again. */
    refOf(key: string) {
      let row = rows.get(key);
      if (!row) {
        const made = { box: null as Box | null, ref: (box: Box | null) => void (made.box = box) };
        rows.set(key, (row = made));
      }
      return row.ref;
    },
    /** Call before changing rows: every one that will change height from the row to hold down to the newest. */
    hold(keys: string[]) {
      before.current = { offset: at.offset, rows: measure(keys.flatMap((key) => rows.get(key)?.box ?? [])) };
    },
    /** Puts the list somewhere, as near to it as its rows allow. */
    put: (_offset: number) => {},
    /** Where to put the list so that this row stands at the top. Null when the row is not drawn. */
    topOf(key: string) {
      const row = rows.get(key)?.box?.getBoundingClientRect();
      const inner = innerOf(list.current);
      return row && inner ? inner.top + inner.height - row.top - at.view : null;
    },
    /** Call when the list says where it is. */
    scrolled: (_offset: number) => {},
    /** Call when the list is still: takes back empty room that is off the screen. */
    trim: () => {},
  }).current;
  tools.scrolled = (to) => {
    at.offset = to;
    if (going && Math.abs(to - offset!) < 1) arrived();
  };
  tools.put = (to) => {
    const box = Math.max(0, contentOf(list.current) - at.view);
    put({ newest, past }, Math.max(0, Math.min(to, box)));
  };
  tools.trim = () => {
    const next = {
      newest: at.offset >= newest ? 0 : newest,
      past: at.offset + at.view <= contentOf(list.current) - past ? 0 : past,
    };
    if (next.newest !== newest || next.past !== past) put(next, at.offset - newest + next.newest);
  };
  const props = useMemo(() => ({
    contentOffset: offset === undefined ? undefined : { x: 0, y: offset },
    maintainVisibleContentPosition: going || roaming ? undefined : { minIndexForVisible: firstHeld },
  }), [offset, going, roaming]);
  return [tools, { newest, past }, props, stage !== 'free'] as const;
}

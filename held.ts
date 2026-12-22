// Upside down, a list grows upwards: a row that opens would lift its own first line. This holds that line where it is.
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

export type Box = { getBoundingClientRect(): { top: number; height: number } };
export type HeldList = {
  scrollToOffset(to: { offset: number; animated: boolean }): void;
  getScrollResponder(): unknown;
};
type Measured = [Box, number][];
/** Everything the list scrolls, as tall as it is now. The list's own report of it comes a moment later. */
const contentOf = (list: HeldList | null) =>
  (list?.getScrollResponder() as { getInnerViewRef?(): Box | null } | null)?.getInnerViewRef?.()?.getBoundingClientRect().height ?? 0;

const measure = (boxes: Box[]): Measured => boxes.map((box) => [box, box.getBoundingClientRect().height]);
const growth = (rows: Measured) => rows.reduce((sum, [box, height]) => sum + box.getBoundingClientRect().height - height, 0);

export function useHeldRow(list: RefObject<HeldList | null>) {
  /** Where the list is and how tall it is. Its onScroll and onLayout keep these. */
  const at = useRef({ offset: 0, view: 0 }).current;
  const rows = useRef(new Map<string, { box: Box | null; ref: (box: Box | null) => void }>()).current;
  const before = useRef<{ offset: number; rows: Measured } | null>(null);
  const goal = useRef<number | null>(null);
  // At either end the list cannot move far enough to hold a line, so it gets that much empty room past its last row.
  const [room, setRoom] = useState({ newest: 0, past: 0 });
  const make = (next: typeof room, offset: number) => {
    goal.current = offset;
    setRoom(next);
  };

  // The new heights are read, and the list told, before the change is drawn.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (was) {
      const grown = growth(was.rows);
      const bare = contentOf(list.current) - room.newest - room.past;
      const offset = was.offset + grown - room.newest;
      const next = { newest: Math.max(0, -offset), past: Math.max(0, offset + at.view - Math.max(bare, at.view)) };
      if (next.newest !== room.newest || next.past !== room.past) return make(next, offset + next.newest);
      if (grown) goal.current = was.offset + grown;
    }
    if (goal.current === null) return;
    list.current?.scrollToOffset({ offset: goal.current, animated: false });
    at.offset = goal.current;
    goal.current = null;
  });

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
    /** Call when the list is still: takes back empty room that is off the screen. */
    trim: () => {},
  }).current;
  tools.trim = () => {
    const { newest, past } = room;
    const next = {
      newest: at.offset >= newest ? 0 : newest,
      past: at.offset + at.view <= contentOf(list.current) - past ? 0 : past,
    };
    if (next.newest !== newest || next.past !== past) make(next, at.offset - newest + next.newest);
  };
  return [tools, room] as const;
}

// Upside down, a list grows upwards: a row that opens would lift its own first line. This holds that line where it is.
import { useLayoutEffect, useRef, type RefObject } from 'react';

export type Box = { getBoundingClientRect(): { height: number } };
type List = { scrollToOffset(to: { offset: number; animated: boolean }): void };

export function useHeld(list: RefObject<List | null>) {
  const offset = useRef(0);
  const rows = useRef(new Map<string, Box>()).current;
  const before = useRef<{ offset: number; rows: [Box, number][] } | null>(null);
  // The new heights are read, and the list told, before the change is drawn.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was) return;
    const grown = was.rows.reduce((sum, [row, height]) => sum + row.getBoundingClientRect().height - height, 0);
    if (grown) list.current?.scrollToOffset({ offset: was.offset + grown, animated: false });
  });
  return {
    offset,
    row: (key: string) => (box: Box | null) => void (box ? rows.set(key, box) : rows.delete(key)),
    /** Call before changing rows: the ones that will change height, from the row to hold down to the newest. */
    hold(keys: string[]) {
      const boxes = keys.flatMap((key) => rows.get(key) ?? []);
      before.current = { offset: offset.current, rows: boxes.map((box) => [box, box.getBoundingClientRect().height]) };
    },
  };
}

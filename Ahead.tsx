// A diary whose coming weeks are planned far ahead. The list opens on today, in the middle; later weeks join at its newest
// end, before every row on the screen. Closed and opened again, the pages read so far are still there.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Row, ruler, s } from './App';
import { useHeldRow, type Box } from './held';
import { middle, span, type Day } from './pages';

const pageDays = 56;
const monday = middle - 1; // today is a Tuesday
const opening = { from: monday - 35, to: monday + 20 };
const earliest = middle - 860;

type Edge = 'more' | 'reading' | 'end';
type State = { days: Day[]; past: Edge; future: Edge };
class Record {
  wait = 300;
  private state: State = { days: span(opening.from, opening.to), past: 'more', future: 'more' };
  private listeners = new Set<() => void>();
  constructor(readonly to: number) {}
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  get = () => this.state;
  private set(next: Partial<State>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((fn) => fn());
  }
  earlier() {
    if (this.state.past !== 'more') return;
    this.set({ past: 'reading' });
    setTimeout(() => {
      const start = this.state.days[0].n;
      const from = Math.max(earliest, start - pageDays);
      this.set({ days: [...span(from, start - 1), ...this.state.days], past: from === earliest ? 'end' : 'more' });
    }, this.wait);
  }
  later() {
    if (this.state.future !== 'more') return;
    this.set({ future: 'reading' });
    setTimeout(() => {
      const last = this.state.days[this.state.days.length - 1].n;
      const to = Math.min(this.to, last + pageDays);
      this.set({ days: [...this.state.days, ...span(last + 1, to)], future: to === this.to ? 'end' : 'more' });
    }, this.wait);
  }
}

type Line = { key: string; kind: 'day' | 'rest'; day: Day; dates: number[]; text?: string } | { key: string; kind: 'words'; dates: []; text: string };
/** Newest first. Rest days side by side are one line. `old`: that line named by its last day. */
function linesOf({ days, past, future }: State, mondays: boolean, old: boolean): Line[] {
  const lines: Line[] = [];
  const words = (key: string, text: string) => lines.push({ key, kind: 'words', dates: [], text });
  if (future === 'reading') words('future', 'Getting later days');
  if (future === 'end') words('future', `Planned to ${days[days.length - 1].date}`);
  let rest: Day[] = [];
  const fold = () => {
    if (rest.length) lines.push({ key: 'rest-' + rest[old ? rest.length - 1 : 0].date, kind: 'rest', day: rest[0], dates: rest.map((d) => d.n), text: `${rest[0].date}, ${rest.length} rest days` });
    rest = [];
  };
  for (const day of [...days].reverse()) {
    const off = day.kind === 'thin' || (mondays && day.n !== middle && (day.n - monday) % 7 === 0);
    if (off) rest.unshift(day);
    else {
      fold();
      lines.push({ key: day.date, kind: 'day', day, dates: [day.n] });
    }
  }
  fold();
  if (past === 'reading') words('past', 'Getting earlier days');
  if (past === 'end') words('past', 'The diary begins here');
  return lines;
}

const weeksAhead = 28;
const newestOf = (state: State) => state.days[state.days.length - 1].n;
/** The diary as if it ended on `last`. */
const endedOn = (state: State, last: number): State =>
  newestOf(state) <= last ? state : { ...state, days: state.days.filter((d) => d.n <= last), future: 'more' };
/** While the list moves its newest end stays as it was. */
const heldTo = (state: State, front: { newest: number; future: Edge } | null): State =>
  !front || newestOf(state) < front.newest ? state : { ...state, days: state.days.filter((d) => d.n <= front.newest), future: front.future };

/** `old`: how it was before, to see the numbers catch it. */
function List({ record, mondays, old, pad }: { record: Record; mondays: boolean; old: boolean; pad: number }) {
  const state = useSyncExternalStore(record.subscribe, record.get, record.get);
  const list = useRef<FlatList<Line>>(null);
  const [rows, room, heldProps, settling] = useHeldRow(list);
  const [moving, setMoving] = useState(false);
  const busy = moving || (!old && settling);
  const [last, setLast] = useState(old ? Infinity : monday + weeksAhead - 1);
  const front = useRef<{ newest: number; future: Edge } | null>(null);
  const shown = useMemo(() => endedOn(state, last), [state, last]);
  const held = useMemo(() => (busy ? heldTo(shown, front.current) : shown), [busy, shown]);
  const lines = useMemo(() => linesOf(held, mondays, old), [held, mondays, old]);
  useLayoutEffect(() => {
    if (!busy) front.current = { newest: newestOf(shown), future: shown.future };
  }, [busy, shown]);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!near || busy) return;
    setNear(false);
    if (!old && rows.at.offset >= rows.at.view) return;
    const next = newestOf(shown) + weeksAhead;
    setLast((was) => Math.max(was, next));
    if (state.future === 'more' && newestOf(state) < next) record.later();
  }, [near, busy, shown, state, record, rows, old]);

  const stopping = useRef<ReturnType<typeof setTimeout> | null>(null);
  const still = (after: number) => {
    if (stopping.current) clearTimeout(stopping.current);
    stopping.current = after < 0 ? null : setTimeout(() => { setMoving(false); rows.trim(); }, after);
  };
  useEffect(() => () => still(-1), []);

  const [open, setOpen] = useState<number | null>(middle);
  const now = useRef({ open });
  now.current = { open };
  const openSeen = useRef(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seeOpen = useRef((inView: boolean) => {
    if (inView || !openSeen.current) {
      if (leaving.current) clearTimeout(leaving.current);
      leaving.current = null;
      openSeen.current = inView;
    } else leaving.current ??= setTimeout(() => {
      leaving.current = null;
      openSeen.current = false;
      setOpen(null);
    }, 300);
  }).current;
  useEffect(() => () => { if (leaving.current) clearTimeout(leaving.current); }, []);
  const tap = useCallback(({ n }: Day) => {
    const was = now.current.open;
    rows.hold(was && was > n ? [String(n), String(was)] : [String(n)]);
    ruler?.mark(n);
    seeOpen(true);
    setOpen(was === n ? null : n);
  }, [rows, seeOpen]);

  // Today in the middle before the first frame is drawn. Never again, and not once the list was touched.
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current) return;
    const row = rows.boxOf(String(middle))?.getBoundingClientRect();
    const box = (frame.current as unknown as Box | null)?.getBoundingClientRect();
    if (!row || !box?.height) return;
    placed.current = true;
    const to = box.top + box.height / 2 - row.top - row.height / 2;
    if (old) return list.current?.scrollToOffset({ offset: to, animated: false });
    rows.at.view = box.height;
    rows.put(to);
  }, [lines, rows]);

  const look = useRef((_: Line[]) => {});
  look.current = (seen) => {
    if (seen.length) seeOpen(seen.some((line) => now.current.open !== null && (line.dates as number[]).includes(now.current.open)));
    if (seen.some((line) => line.key === lines[0]?.key)) setNear(true);
  };
  const onSeen = useRef(({ viewableItems }: { viewableItems: { item: Line }[] }) => look.current(viewableItems.map((v) => v.item))).current;
  return (
    <View ref={frame} collapsable={false} style={{ flex: 1 }}>
      <FlatList
        ref={list}
        testID="list"
        data={lines}
        inverted
        keyExtractor={(line) => line.key}
        renderItem={({ item }) =>
          item.kind === 'day' ? <Row day={item.day} marked={false} open={open === item.day.n} tap={tap} box={rows.refOf(String(item.day.n))} />
          : <View testID={item.kind === 'rest' ? 'row-' + item.day.n : undefined} style={{ paddingHorizontal: 16, paddingVertical: 4 }}><Text style={s.small}>{item.text}</Text></View>}
        initialNumToRender={old ? 36 : 40}
        contentOffset={heldProps.contentOffset}
        maintainVisibleContentPosition={old && heldProps.maintainVisibleContentPosition ? { minIndexForVisible: 0 } : heldProps.maintainVisibleContentPosition}
        scrollsToTop={false}
        scrollEventThrottle={16}
        onLayout={(e) => void (rows.at.view = e.nativeEvent.layout.height)}
        onScroll={({ nativeEvent: { contentOffset: { y } } }) => {
          rows.scrolled(y);
          if (y < rows.at.view) setNear(true);
        }}
        onScrollBeginDrag={() => { placed.current = !old || placed.current; still(-1); setMoving(true); }}
        onScrollEndDrag={() => still(120)}
        onMomentumScrollBegin={() => { still(-1); setMoving(true); }}
        onMomentumScrollEnd={() => still(0)}
        onViewableItemsChanged={onSeen}
        onEndReached={() => record.earlier()}
        onEndReachedThreshold={1}
        contentContainerStyle={{ paddingTop: pad + room.newest, paddingBottom: 8 + room.past }}
      />
    </View>
  );
}

const plans = [42, 56, 70, 91, 133, 182];
export function Ahead() {
  const { top, bottom } = useSafeAreaInsets();
  const [to, setTo] = useState(91);
  const [mondays, setMondays] = useState(false);
  const [old, setOld] = useState(false);
  const [slow, setSlow] = useState(false);
  const [book, setBook] = useState(0);
  const [opened, setOpened] = useState(true);
  useState(() => ruler?.mark(-1));
  const record = useMemo(() => new Record(middle + to), [to, mondays, old, book]);
  record.wait = slow ? 1500 : 300;
  const { days, past, future } = useSyncExternalStore(record.subscribe, record.get, record.get);
  // A new plan starts closed, with nothing read yet.
  const fresh = (change: () => void) => () => { change(); setOpened(false); setBook((n) => n + 1); };
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {plans.map((n) => <Button key={n} id={'plan-' + n} on={n === to} onPress={fresh(() => setTo(n))} />)}
          <Button id="mondays" on={mondays} onPress={fresh(() => setMondays(!mondays))} />
          <Button id="old" on={old} onPress={fresh(() => setOld(!old))} />
          <Button id="slow" on={slow} onPress={() => setSlow(!slow)} />
          <Button id="opened" on={opened} onPress={() => { if (!opened) ruler?.mark(-1); setOpened(!opened); }} />
        </View>
        <Text style={s.small} testID="report">{`Report: planned ${to} days ahead${mondays ? ', Mondays off' : ''}${old ? ', old' : ''}, ${days.length} days, earlier ${past}, later ${future}`}</Text>
      </View>
      <View style={s.rule} />
      {opened ? <List key={String(book)} record={record} mondays={mondays} old={old} pad={bottom} /> : <View style={{ flex: 1 }} />}
    </View>
  );
}

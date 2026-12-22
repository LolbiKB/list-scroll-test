// Does a long list of days hold still while earlier days join it? The same rows in React Native's own FlatList, the
// usual way up and upside down (`inverted`). Every row, and the header, carries a number a recording can be read by.
import React, { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeldRow, type Box } from './held';
import { Pages, type Day, type Speed } from './pages';
import { Ahead } from './Ahead';

export const ruler = requireOptionalNativeModule('Ruler');
ruler?.start();

/** 16 cells: dark, light, 12 bits, odd parity, dark. */
function cellsOf(n: number) {
  const bits = Array.from({ length: 12 }, (_, i) => (n >> (11 - i)) & 1);
  return [1, 0, ...bits, 1 - (bits.reduce((sum, bit) => sum + bit, 0) % 2), 1];
}
/** Above any day's number: the header says how many days the list holds. */
const countCode = 2700;
const Code = ({ n }: { n: number }) => (
  <View style={s.code}>
    {cellsOf(n).map((on, i) => (
      <View key={i} style={{ width: 5, height: 12, backgroundColor: on ? '#1b1b1b' : '#fff' }} />
    ))}
  </View>
);

const words = ['Rain, then sun', 'Long walk', 'Market and lunch', 'Reading', 'Garden'];
type RowProps = { day: Day; marked: boolean; open: boolean; tap: (day: Day) => void; box: (view: Box | null) => void };
export const Row = memo(function Row({ day, marked, open, tap, box }: RowProps) {
  const { n, date, kind, extra } = day;
  const lines = (kind === 'tall' ? 2 : 0) + extra + (open ? 4 : 0);
  const thin = kind === 'thin';
  return (
    <View ref={box} testID={'row-' + n} style={s.row}>
      <Pressable onPress={() => tap(day)} style={{ paddingVertical: thin ? 4 : 12, gap: 8 }}>
        <Text style={thin ? s.small : s.text}>{`${date} ${thin ? 'Rest day' : words[n % words.length]}`}</Text>
        {!thin && (
          <View style={s.bar}>
            <View style={[s.part, { left: '10%', right: '45%', backgroundColor: '#dfe7df' }]} />
            <View style={[s.part, { left: '58%', right: '12%', backgroundColor: '#dfe7df' }]} />
            <View style={[s.part, { left: `${10 + (n % 7)}%`, right: '20%', backgroundColor: '#3f7d58' }]} />
            <View style={[s.part, { left: '88%', width: 4, backgroundColor: '#1b1b1b' }]} />
          </View>
        )}
        {marked && <Code n={n} />}
        {Array.from({ length: lines }, (_, i) => (
          <Text key={i} style={s.line}>{`Note ${i + 1}`}</Text>
        ))}
      </Pressable>
      <View style={s.rule} />
    </View>
  );
});

export const Button = ({ id, on, onPress }: { id: string; on?: boolean; onPress: () => void }) => (
  <Pressable testID={id} accessibilityRole="button" onPress={onPress} style={[s.button, on && { backgroundColor: '#cfe3d6' }]}>
    <Text style={s.small}>{id}</Text>
  </Pressable>
);

function Screen({ more }: { more: React.ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  const pages = useMemo(() => new Pages(), []);
  const { days, edge } = useSyncExternalStore(pages.subscribe, pages.get, pages.get);
  const [speed, setSpeed] = useState<Speed>('quick');
  pages.speed = speed;
  const [flip, setFlip] = useState(false);
  const [hold, setHold] = useState(true);
  const data = useMemo(() => (flip ? [...days].reverse() : days), [days, flip]);

  // Upside down opens on the last day; both start from the earliest. The numbers wait until the list has opened, so
  // changing lists is never read as a jump.
  const list = useRef<FlatList<Day>>(null);
  const heights = useRef({ list: 0, days: 0 }).current;
  const [marked, setMarked] = useState(false);
  // One row open at a time. `lift` leaves the opened row to rise, so the measure is seen to catch it.
  const [held, room, heldProps] = useHeldRow(list);
  const [open, setOpen] = useState<string | null>(null);
  const [lift, setLift] = useState(false);
  const tap = useRef((_: Day) => {});
  tap.current = ({ date, n }) => {
    if (flip && !lift) {
      held.hold(open && open > date ? [date, open] : [date]);
    }
    ruler?.mark(n);
    openSeen.current = true;
    setOpen(open === date ? null : date);
  };
  // An open row closes once it leaves the screen.
  const openSeen = useRef(false);
  const seen = useRef((_: Day[]) => {});
  seen.current = (all) => {
    const inView = all.some((d) => d.date === open);
    if (openSeen.current && !inView) setOpen(null);
    openSeen.current = inView;
  };
  const onSeen = useRef(({ viewableItems }: { viewableItems: { item: Day }[] }) => seen.current(viewableItems.map((v) => v.item))).current;
  const onTap = useRef((day: Day) => tap.current(day)).current;
  useEffect(() => {
    setMarked(false);
    const go = setTimeout(() => flip && list.current?.scrollToOffset({ offset: heights.days - heights.list, animated: false }), 400);
    const mark = setTimeout(() => setMarked(true), 900);
    return () => {
      clearTimeout(go);
      clearTimeout(mark);
    };
  }, [flip, hold, heights]);

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['quick', 'slow', 'offline', 'glide', 'finger', 'bounce'] as const).map((a) => (
            <Button key={a} id={a} on={a === speed} onPress={() => setSpeed(a)} />
          ))}
          <Button id="retry" onPress={() => pages.retry()} />
          <Button id="flip" on={flip} onPress={() => setFlip(!flip)} />
          <Button id="hold-off" on={!hold} onPress={() => setHold(!hold)} />
          <Button id="grow-newer" onPress={() => pages.grow('newer')} />
          <Button id="grow-older" onPress={() => pages.grow('older')} />
          <Button id="grow-in-glide" onPress={() => void (pages.growOn = 'glide')} />
          <Button id="grow-by-finger" onPress={() => void (pages.growOn = 'finger')} />
          {more}
          <Button id="lift" on={lift} onPress={() => setLift(!lift)} />
        </View>
        <Text style={s.small} testID="report">{`Report: ${flip ? 'upside down' : 'usual way up'}${hold ? '' : ', hold off'}, ${days.length} days, earlier ${edge}`}</Text>
        <View style={{ height: 16 }}>{marked && <Code n={countCode + days.length} />}</View>
      </View>
      <View style={s.rule} />
      <FlatList
        key={`${flip} ${hold}`}
        ref={list}
        testID="list"
        data={data}
        inverted={flip}
        keyExtractor={(d) => d.date}
        renderItem={({ item }) => <Row day={item} marked={marked} open={open === item.date} tap={onTap} box={held.refOf(item.date)} />}
        contentOffset={heldProps.contentOffset}
        maintainVisibleContentPosition={hold ? heldProps.maintainVisibleContentPosition : undefined}
        onLayout={(e) => void (held.at.view = heights.list = e.nativeEvent.layout.height)}
        onContentSizeChange={(_w, h) => void (heights.days = h)}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setTimeout(() => pages.now('finger'), 150)}
        onMomentumScrollBegin={() => setTimeout(() => pages.now('glide'), 150)}
        onMomentumScrollEnd={() => held.trim()}
        onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
          held.scrolled(contentOffset.y);
          const above = flip ? contentSize.height - layoutMeasurement.height - contentOffset.y : contentOffset.y;
          if (above < -30) pages.now('bounce');
        }}
        onViewableItemsChanged={onSeen}
        onStartReached={() => !flip && pages.earlier()}
        onStartReachedThreshold={1}
        onEndReached={() => flip && pages.earlier()}
        onEndReachedThreshold={1}
        contentContainerStyle={flip ? { paddingTop: bottom + room.newest, paddingBottom: room.past } : { paddingBottom: bottom }}
      />
    </View>
  );
}

export default function App() {
  const [ahead, setAhead] = useState(false);
  return (
    <SafeAreaProvider>
      {ahead ? <Ahead /> : <Screen more={<Button id="ahead" onPress={() => setAhead(true)} />} />}
    </SafeAreaProvider>
  );
}

export const s = StyleSheet.create({
  row: { paddingHorizontal: 16 },
  text: { fontSize: 15, lineHeight: 20, color: '#1b1b1b' },
  small: { fontSize: 13, lineHeight: 18, color: '#555' },
  line: { fontSize: 17, lineHeight: 24, color: '#1b1b1b' },
  bar: { height: 16 },
  part: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: '#ccc' },
  code: { position: 'absolute', right: 0, top: 4, flexDirection: 'row' },
  button: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#eee' },
});

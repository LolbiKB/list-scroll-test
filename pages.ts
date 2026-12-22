// A made-up diary, handed out in pages of 56 days after a wait, or refused.
const dayMs = 86400000;
export const numberOf = (date: string) => Math.round((Date.parse(date) - Date.parse('2020-01-01')) / dayMs);
export const dateOf = (n: number) => new Date(Date.parse('2020-01-01') + n * dayMs).toISOString().slice(0, 10);

export type Day = { n: number; date: string; kind: 'thin' | 'usual' | 'tall'; extra: number };
export type Speed = 'quick' | 'slow' | 'offline';
const waits: Record<Speed, number> = { quick: 300, slow: 3000, offline: 600 };
const pageDays = 56;
export const middle = numberOf('2026-12-22');
const first = numberOf('2023-08-14');
const last = middle + 17;

const make = (n: number): Day => {
  const date = dateOf(n);
  const weekday = new Date(date).getUTCDay();
  return { n, date, kind: weekday === 0 || weekday === 6 ? 'thin' : date.endsWith('05') ? 'tall' : 'usual', extra: 0 };
};
const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => make(from + i));

export class Pages {
  speed: Speed = 'quick';
  private state = { days: span(middle - 49, last), edge: 'more' as 'more' | 'reading' | 'failed' | 'end' };
  private listeners = new Set<() => void>();
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  get = () => this.state;
  private set(next: Partial<typeof this.state>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((fn) => fn());
  }

  /** The list came near its earliest day. After a refusal nothing is asked for until `retry`. */
  earlier() {
    if (this.state.edge !== 'more') return;
    this.set({ edge: 'reading' });
    setTimeout(() => {
      if (this.speed === 'offline') return this.set({ edge: 'failed' });
      const start = this.state.days[0].n;
      const from = Math.max(first, start - pageDays);
      this.set({ days: [...span(from, start - 1), ...this.state.days], edge: from === first ? 'end' : 'more' });
    }, waits[this.speed]);
  }
  retry() {
    if (this.state.edge !== 'failed') return;
    this.set({ edge: 'more' });
    this.earlier();
  }
  /** Three seconds from now ten days change height: the newest ten up to the middle day, or the earliest ten held. */
  growSoon(side: 'newer' | 'older') {
    setTimeout(() => {
      const from = side === 'newer' ? middle - 9 : this.state.days[0].n;
      this.set({ days: this.state.days.map((d) => (d.n >= from && d.n < from + 10 ? { ...d, extra: d.extra + 2 } : d)) });
    }, 3000);
  }
}

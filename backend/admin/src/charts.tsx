import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

const HEIGHT = 180;
const TOP = 10;
const BOTTOM = 24;
const LEFT = 46;

/** Rounds up to a number that splits into halves cleanly. */
function niceMax(value: number) {
  if (value <= 2) return 2;
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].map((n) => n * unit).find((n) => n >= value)!;
}

const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
const dateLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export interface Series { values: number[]; total: number; previous: number }

/** One measure, day by day. The table view carries the same numbers. */
export function DailyChart({ title, series, dates, format, tick }: {
  title: string;
  series: Series;
  dates: string[];
  format: (value: number) => string;
  /** Put before axis numbers, such as a currency sign. */
  tick?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);

  const { values } = series;
  const max = niceMax(Math.max(...values));
  const slot = Math.max(0, width - LEFT) / values.length;
  const bar = Math.max(1, Math.min(24, slot - 2));
  const plot = HEIGHT - TOP - BOTTOM;
  const y = (v: number) => TOP + plot * (1 - v / max);
  const middle = (i: number) => LEFT + slot * (i + 0.5);

  const move = (e: PointerEvent) => {
    const i = Math.floor((e.clientX - box.current!.getBoundingClientRect().left - LEFT) / slot);
    setAt(i >= 0 && i < values.length ? i : null);
  };
  const step = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(values.length - 1, (i ?? (by > 0 ? -1 : values.length)) + by)));
  };

  const column = (v: number, i: number) => {
    const top = y(v);
    const x = middle(i) - bar / 2;
    const r = Math.min(4, bar / 2, y(0) - top);
    return `M${x},${y(0)}V${top + r}Q${x},${top} ${x + r},${top}H${x + bar - r}Q${x + bar},${top} ${x + bar},${top + r}V${y(0)}Z`;
  };

  return (
    <section className="card chart">
      <h3>{title}</h3>
      <div className="chart-total">
        <strong>{format(series.total)}</strong>
        <Change series={series} days={values.length} />
      </div>
      <div
        className="plot" ref={box} tabIndex={0} role="img"
        aria-label={`${title}: ${format(series.total)} in the last ${values.length} days. Use the arrow keys to read each day.`}
        onPointerMove={move} onPointerLeave={() => setAt(null)} onKeyDown={step} onBlur={() => setAt(null)}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden>
            {[0, max / 2, max].map((v) => (
              <g key={v}>
                <line className={v ? 'grid' : 'axis'} x1={LEFT} x2={width} y1={y(v)} y2={y(v)} />
                <text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{v ? `${tick ?? ''}${compact.format(v)}` : 0}</text>
              </g>
            ))}
            {values.map((v, i) => v > 0 && (
              <path key={dates[i]} className={at === null || at === i ? 'bar' : 'bar dim'} d={column(v, i)} />
            ))}
            <text x={LEFT} y={HEIGHT - 5}>{dateLabel(dates[0])}</text>
            <text x={width} y={HEIGHT - 5} textAnchor="end">Today</text>
          </svg>
        )}
        {at !== null && (
          <div
            className="tooltip" role="status"
            style={{ left: Math.max(60, Math.min(width - 60, middle(at))), top: Math.max(0, y(values[at]) - 58) }}
          >
            <strong>{format(values[at])}</strong>
            {dateLabel(dates[at])}
          </div>
        )}
      </div>
    </section>
  );
}

function Change({ series: { total, previous }, days }: { series: Series; days: number }) {
  if (previous === 0) return <span className="change">None in the {days} days before</span>;
  const percent = Math.round(((total - previous) / previous) * 100);
  if (percent === 0) return <span className="change">Same as the {days} days before</span>;
  const up = percent > 0;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="change">
      <b className={up ? 'up' : 'down'}><Arrow size={15} aria-hidden />{up ? '+' : ''}{percent}%</b> vs the {days} days before
    </span>
  );
}

export function DailyTable({ dates, columns }: {
  dates: string[]; columns: { title: string; series: Series; format: (value: number) => string }[];
}) {
  return (
    <section className="card flush">
      <div className="table-wrap tall">
        <table>
          <thead><tr><th>Day</th>{columns.map((c) => <th key={c.title} className="right">{c.title}</th>)}</tr></thead>
          <tbody>
            {dates.map((d, i) => (
              <tr key={d}>
                <td data-label="Day">{dateLabel(d)}</td>
                {columns.map((c) => <td key={c.title} data-label={c.title} className="right">{c.format(c.series.values[i])}</td>)}
              </tr>
            )).reverse()}
          </tbody>
        </table>
      </div>
    </section>
  );
}

import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban, Banknote, CalendarClock, CarFront, CheckCircle2, ChevronRight, Store, Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { day, dayTime, naira, useApi } from '../api';
import type { CarRow, PaymentRow } from '../api';
import { DailyChart, DailyTable } from '../charts';
import type { Series } from '../charts';
import { Initials, Loaded, PageTitle, Thumb, useCan, useMe } from '../ui';

interface Waiting<T> { count: number; rows: T[] }
interface Data {
  users: number; suspended: number; dealers: number; liveCars: number; removed: number;
  income: { naira: number; payments: number } | null;
  attention: {
    cars: Waiting<CarRow> | null;
    payments: Waiting<PaymentRow> | null;
    plans: Waiting<{ id: string; fullName: string; plan: string; endsAt: string }>;
  };
}
interface Trends {
  days: number; dates: string[];
  income: Series | null; users: Series; cars: Series; calls: Series;
}

const plural = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;

function Tile({ icon: Icon, label, value, note, to }: {
  icon: LucideIcon; label: string; value: ReactNode; note: string; to?: string;
}) {
  const body = (
    <>
      <span className="tile-icon"><Icon size={20} aria-hidden /></span>
      <span className="tile-label">{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </>
  );
  return to ? <Link className="tile" to={to}>{body}</Link> : <div className="tile">{body}</div>;
}

function Task({ title, count, action, to, clear, children }: {
  title: string; count: number; action: string; to: string; clear: string; children: ReactNode;
}) {
  return (
    <section className="card task">
      <h3>{title}{count > 0 && <span className="count">{count}</span>}</h3>
      {count === 0
        ? <p className="all-clear"><CheckCircle2 size={18} aria-hidden />{clear}</p>
        : <><ul>{children}</ul><Link className="more" to={to}>{action}<ChevronRight size={16} aria-hidden /></Link></>}
    </section>
  );
}

const Item = ({ to, picture, title, note }: { to: string; picture: ReactNode; title: string; note: string }) => (
  <li><Link to={to}>{picture}<span className="stack"><b>{title}</b><small>{note}</small></span></Link></li>
);

const RANGES = [7, 30, 90];

function TrendCharts() {
  const [days, setDays] = useState(30);
  const [asTable, setAsTable] = useState(false);
  const count = (v: number) => v.toLocaleString();
  return (
    <>
      <div className="section-head">
        <h2>Growth</h2>
        <div className="filters" role="group" aria-label="Period">
          {RANGES.map((n) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}
        </div>
        <span className="spacer" />
        <button className="link" onClick={() => setAsTable(!asTable)}>{asTable ? 'Show charts' : 'Show as table'}</button>
      </div>
      <Loaded query={useApi<Trends>(`/trends?days=${days}`)}>
        {(t) => {
          const charts = [
            ...(t.income ? [{ title: 'Income', series: t.income, format: naira, tick: '₦' }] : []),
            { title: 'New users', series: t.users, format: count },
            { title: 'New cars', series: t.cars, format: count },
            { title: 'Video calls', series: t.calls, format: count },
          ];
          return asTable
            ? <DailyTable dates={t.dates} columns={charts} />
            : <div className="charts">{charts.map((c) => <DailyChart key={c.title} dates={t.dates} {...c} />)}</div>;
        }}
      </Loaded>
    </>
  );
}

export default function Overview() {
  const can = useCan();
  const me = useMe();
  return (
    <>
      <PageTitle title="Overview" note={`Welcome back, ${me.fullName.split(' ')[0]}. Here is how CarBank is doing.`} />
      <Loaded query={useApi<Data>('/overview')}>
        {({ attention: { cars, payments, plans }, ...d }) => (
          <>
            <div className="tiles">
              {d.income && <Tile icon={Banknote} label="Income this month" value={naira(d.income.naira)} note={plural(d.income.payments, 'payment')} to="/payments?filter=paid" />}
              <Tile icon={CarFront} label="Live cars" value={d.liveCars.toLocaleString()} note={`${d.removed} removed by staff`} to={can('cars.view') ? '/cars?filter=live' : undefined} />
              <Tile icon={Users} label="Users" value={d.users.toLocaleString()} note="With a CarBank account" to="/users" />
              <Tile icon={Store} label="Dealers" value={d.dealers.toLocaleString()} note="On a paid plan" to="/users?filter=dealers" />
              <Tile icon={Ban} label="Suspended" value={d.suspended.toLocaleString()} note="Cannot sign in" to="/users?filter=suspended" />
            </div>
            <div className="section-head"><h2>Needs attention</h2></div>
            <div className="tasks">
              {cars && (
                <Task title="Cars to check" count={cars.count} action="Start reviewing" to="/review" clear="Every live car has been checked.">
                  {cars.rows.map((c) => (
                    <Item key={c.id} to={`/cars/${c.id}`} picture={<Thumb url={c.video} />} title={c.name} note={`${naira(c.priceNaira)}, ${c.seller.fullName}`} />
                  ))}
                </Task>
              )}
              {payments && (
                <Task title="Payments not completed" count={payments.count} action="See all" to="/payments?filter=open" clear="None in the last 7 days.">
                  {payments.rows.map((p) => (
                    <Item key={p.id} to={`/users/${p.user.id}`} picture={<Initials name={p.user.fullName} />} title={p.user.fullName} note={`${naira(p.naira)}, ${dayTime(p.createdAt)}`} />
                  ))}
                </Task>
              )}
              <Task title="Plans ending this week" count={plans.count} action="See all dealers" to="/users?filter=dealers" clear="No plans end in the next 7 days.">
                {plans.rows.map((u) => (
                  <Item key={u.id} to={`/users/${u.id}`} picture={<span className="initials"><CalendarClock size={18} aria-hidden /></span>} title={u.fullName} note={`${u.plan} plan, ends ${day(u.endsAt)}`} />
                ))}
              </Task>
            </div>
            <TrendCharts />
          </>
        )}
      </Loaded>
    </>
  );
}

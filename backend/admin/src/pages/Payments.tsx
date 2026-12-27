import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, dayTime, naira } from '../api';
import type { PaymentRow } from '../api';
import { Chip, List, PageTitle } from '../ui';
import type { Column } from '../ui';

export const PaidChip = ({ paid }: { paid: boolean }) =>
  paid ? <Chip tone="good">Paid</Chip> : <Chip tone="warn">Not completed</Chip>;

const RESULTS = {
  success: 'Paid. The car or plan is now on.',
  pending: 'Not paid yet.',
  underpaid: 'Paid too little, so nothing was turned on.',
};

/** For a customer who says they paid: asks Paystack or Flutterwave again. */
function Recheck({ payment }: { payment: PaymentRow }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    try {
      const { result } = await api<{ result: keyof typeof RESULTS }>(`/payments/${payment.id}/recheck`, {});
      setNote(RESULTS[result]);
    } catch (err) {
      setNote((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (payment.paid) return null;
  return (
    <span className="stack">
      <button className="link" onClick={check} disabled={busy}>{busy ? 'Checking...' : 'Check again'}</button>
      {note && <small role="status">{note}</small>}
    </span>
  );
}

const COLUMNS: Column<PaymentRow>[] = [
  { label: 'Started', cell: (p) => dayTime(p.createdAt) },
  { label: 'Customer', cell: (p) => <Link to={`/users/${p.user.id}`}>{p.user.fullName}</Link> },
  { label: 'For', cell: (p) => p.plan },
  { label: 'Amount', cell: (p) => naira(p.naira), right: true },
  { label: 'Status', cell: (p) => <PaidChip paid={p.paid} /> },
  { label: 'Provider', cell: (p) => <span className="stack">{p.provider}<code>{p.reference}</code></span> },
  { label: 'Action', cell: (p) => <Recheck payment={p} /> },
];

interface Summary { summary: { paidNaira: number; paid: number; open: number } }

export default function Payments() {
  return (
    <>
      <PageTitle title="Payments" note="Everything started through Paystack or Flutterwave. The totals follow the filters below." />
      <List<PaymentRow, Summary>
        path="/payments" search="Search customer or reference" empty="No payments found." exportable
        filters={{ paid: 'Paid', open: 'Not completed' }}
        columns={COLUMNS}
        controls={(value, change) => (
          <>
            <label className="inline">Provider
              <select value={value('provider')} onChange={(e) => change({ provider: e.target.value })}>
                <option value="">All</option>
                <option value="paystack">Paystack</option>
                <option value="flutterwave">Flutterwave</option>
              </select>
            </label>
            <label className="inline">From
              <input type="date" value={value('from')} max={value('to') || undefined} onChange={(e) => change({ from: e.target.value })} />
            </label>
            <label className="inline">To
              <input type="date" value={value('to')} min={value('from') || undefined} onChange={(e) => change({ to: e.target.value })} />
            </label>
          </>
        )}
        summary={({ summary: s }) => (
          <div className="tiles">
            <div className="tile"><span className="tile-label">Money received</span><strong>{naira(s.paidNaira)}</strong></div>
            <div className="tile"><span className="tile-label">Paid</span><strong>{s.paid.toLocaleString()}</strong></div>
            <div className="tile"><span className="tile-label">Not completed</span><strong>{s.open.toLocaleString()}</strong></div>
          </div>
        )}
      />
    </>
  );
}

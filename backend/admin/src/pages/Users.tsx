import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Ban, Undo2 } from 'lucide-react';
import { api, day, dayTime, naira, useApi } from '../api';
import type { CarRow, PaymentRow } from '../api';
import { Chip, Dialog, ErrorNote, Facts, Initials, List, Loaded, PageTitle, ReasonField, Table, useCan } from '../ui';
import { CAR_COLUMNS } from './Cars';
import { PaidChip } from './Payments';

interface UserRow {
  id: string; fullName: string; email: string; phone: string; state: string;
  plan: string; suspended: boolean; liveCars: number; createdAt: string;
}

export function Users() {
  const can = useCan();
  return (
    <>
      <PageTitle title="Users" note="Everyone with a CarBank account. A dealer is anyone with a paid plan." />
      <List<UserRow>
        path="/users" search="Search name, email or phone" empty="No users found."
        exportable={can('users.export')}
        filters={{ dealers: 'Dealers', individuals: 'Individuals', suspended: 'Suspended' }}
        columns={[
          { label: 'Name', cell: (u) => <Link className="pictured" to={`/users/${u.id}`}><Initials name={u.fullName} />{u.fullName}</Link> },
          { label: 'Contact', cell: (u) => <span className="stack">{u.phone}<small>{u.email}</small></span> },
          { label: 'State', cell: (u) => u.state },
          { label: 'Plan', cell: (u) => u.plan },
          { label: 'Live cars', cell: (u) => u.liveCars, right: true },
          { label: 'Joined', cell: (u) => day(u.createdAt) },
          { label: 'Status', cell: (u) => (u.suspended ? <Chip tone="bad">Suspended</Chip> : <Chip tone="good">Active</Chip>) },
        ]}
      />
    </>
  );
}

interface UserData {
  user: {
    id: string; fullName: string; email: string; phone: string; state: string; lga: string | null;
    plan: string; planEndsAt: string | null; suspendedAt: string | null; suspendedReason: string | null;
    createdAt: string; calls: number;
  };
  cars: CarRow[] | null;
  payments: Omit<PaymentRow, 'user'>[] | null;
}

export function UserPage() {
  const { id } = useParams();
  const can = useCan();
  const query = useApi<UserData>(`/users/${id}`);
  const [suspending, setSuspending] = useState(false);
  const [error, setError] = useState('');

  const restore = () => {
    setError('');
    api(`/users/${id}/restore`, {}).then(query.reload, (err: Error) => setError(err.message));
  };

  return (
    <Loaded query={query}>
      {({ user, cars, payments }) => (
        <>
          <Link className="back" to="/users">← All users</Link>
          <PageTitle title={user.fullName} note={`Joined ${day(user.createdAt)}`}>
            {can('users.suspend') && (user.suspendedAt
              ? <button className="btn primary" onClick={restore}><Undo2 size={17} aria-hidden />Lift suspension</button>
              : <button className="btn danger" onClick={() => setSuspending(true)}><Ban size={17} aria-hidden />Suspend user</button>)}
          </PageTitle>
          {error && <ErrorNote>{error}</ErrorNote>}
          {user.suspendedAt && (
            <p className="notice bad"><strong>Suspended {dayTime(user.suspendedAt)}:</strong> {user.suspendedReason}</p>
          )}
          <section className="card">
            <Facts items={[
              ['Phone', <a href={`tel:${user.phone}`}>{user.phone}</a>],
              ['Email', user.email],
              ['Location', [user.lga, user.state].filter(Boolean).join(', ')],
              ['Plan', user.planEndsAt ? `${user.plan}, ends ${day(user.planEndsAt)}` : user.plan],
              ['Video calls', user.calls],
            ]} />
          </section>
          {cars && (
            <section className="card flush">
              <h2>Cars</h2>
              <Table rows={cars} columns={CAR_COLUMNS} empty="No cars listed." />
            </section>
          )}
          {payments && (
            <section className="card flush">
              <h2>Payments</h2>
              <Table
                rows={payments} empty="No payments."
                columns={[
                  { label: 'Date', cell: (p) => dayTime(p.createdAt) },
                  { label: 'For', cell: (p) => p.plan },
                  { label: 'Amount', cell: (p) => naira(p.naira), right: true },
                  { label: 'Status', cell: (p) => <PaidChip paid={p.paid} /> },
                  { label: 'Reference', cell: (p) => <code>{p.reference}</code> },
                ]}
              />
            </section>
          )}
          {suspending && (
            <Dialog
              title={`Suspend ${user.fullName}?`} submit="Suspend user" danger onClose={() => setSuspending(false)}
              onSubmit={async (f) => {
                await api(`/users/${id}/suspend`, { reason: f.get('reason') });
                setSuspending(false);
                query.reload();
              }}
            >
              <p>They will be signed out, their cars will be hidden and any call will end. You can lift this later.</p>
              <ReasonField hint="Only staff can see this." />
            </Dialog>
          )}
        </>
      )}
    </Loaded>
  );
}

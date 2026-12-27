import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, ListChecks, Trash2, Undo2, VideoOff } from 'lucide-react';
import { api, day, dayTime, naira, useApi } from '../api';
import type { CarRow } from '../api';
import {
  CarChip, Chip, ErrorNote, Facts, List, Loaded, PageTitle, RemoveDialog, Thumb, useCan,
} from '../ui';
import type { Column } from '../ui';

const CAR: Column<CarRow> = {
  label: 'Car',
  cell: (c) => <Link className="pictured" to={`/cars/${c.id}`}><Thumb url={c.video} />{c.name}</Link>,
};
const SELLER: Column<CarRow> = {
  label: 'Seller', cell: (c) => <Link to={`/users/${c.seller.id}`}>{c.seller.fullName}</Link>,
};
const REST: Column<CarRow>[] = [
  { label: 'Price', cell: (c) => naira(c.priceNaira), right: true },
  { label: 'State', cell: (c) => c.state },
  { label: 'Added', cell: (c) => day(c.createdAt) },
  {
    label: 'Status',
    cell: (c) => (
      <span className="chips">
        <CarChip status={c.status} />
        {c.status === 'live' && !c.checked && <Chip tone="warn">To check</Chip>}
      </span>
    ),
  },
];
export const CAR_COLUMNS = [CAR, ...REST];

function BulkActions({ ids, done, onChange }: {
  ids: string[]; done: (message: string) => void; onChange: () => void;
}) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');
  const run = async (action: 'check' | 'remove', reason?: string) => {
    const { changed } = await api<{ changed: number }>('/cars/bulk', { action, ids, reason });
    const skipped = ids.length - changed;
    const did = action === 'check' ? 'approved' : 'removed';
    onChange();
    done(`${changed} ${changed === 1 ? 'car' : 'cars'} ${did}.${skipped ? ` ${skipped} already ${did}.` : ''}`);
  };
  return (
    <>
      <button className="btn" onClick={() => { setError(''); run('check').catch((e: Error) => setError(e.message)); }}>
        <Check size={16} aria-hidden />Approve
      </button>
      <button className="btn danger" onClick={() => setRemoving(true)}><Trash2 size={16} aria-hidden />Remove</button>
      {error && <ErrorNote>{error}</ErrorNote>}
      {removing && (
        <RemoveDialog
          title={`Remove ${ids.length} ${ids.length === 1 ? 'car' : 'cars'}?`} onClose={() => setRemoving(false)}
          onRemove={(reason) => run('remove', reason)}
        />
      )}
    </>
  );
}

export function Cars({ onChange }: { onChange: () => void }) {
  const can = useCan();
  return (
    <>
      <PageTitle title="Cars" note="Cars go live as soon as they are paid for. Check new ones and remove any that break the rules.">
        {can('cars.moderate') && <Link className="btn primary" to="/review"><ListChecks size={17} aria-hidden />Review cars</Link>}
      </PageTitle>
      <List<CarRow>
        path="/cars" search="Search make, model, year, state or seller" empty="No cars found."
        filters={{ unchecked: 'To check', live: 'Live', removed: 'Removed', unpaid: 'Not paid', sold: 'Sold', expired: 'Expired' }}
        columns={[CAR, SELLER, ...REST]}
        exportable={can('cars.export')}
        nameOf={(c) => c.name}
        bulk={can('cars.moderate') ? (ids, done) => <BulkActions ids={ids} done={done} onChange={onChange} /> : undefined}
      />
    </>
  );
}

export interface Car extends Omit<CarRow, 'seller' | 'checked' | 'video'> {
  seller: { id: string; fullName: string; phone: string; email: string; suspended: boolean };
  vin: string | null;
  mileageKm: number; previousOwners: number; condition: string; customDutyPaid: boolean;
  lga: string | null; area: string | null; expiresAt: string;
  exteriorVideoUrl: string; interiorVideoUrl: string;
  removedAt: string | null; removedReason: string | null; reviewedAt: string | null;
  calls: number; messages: number;
}

const CONDITIONS: Record<string, string> = {
  FOREIGN_USED: 'Tokunbo', NIGERIAN_USED: 'Nigerian used', BRAND_NEW: 'Brand new',
};

function Video({ title, url }: { title: string; url: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <figure>
      <figcaption>{title}</figcaption>
      {failed
        ? <div className="no-video"><VideoOff size={28} aria-hidden />This video will not play. Ask the seller to upload it again.</div>
        : <video src={url} controls preload="metadata" playsInline onError={() => setFailed(true)} />}
    </figure>
  );
}

export const CarVideos = ({ car }: { car: Car }) => (
  <section className="card videos">
    <Video title="Outside and engine" url={car.exteriorVideoUrl} />
    <Video title="Inside and dashboard" url={car.interiorVideoUrl} />
  </section>
);

export function CarFacts({ car }: { car: Car }) {
  const facts: [string, ReactNode][] = [
    ['Status', <CarChip status={car.status} />],
    ['Checked by staff', car.reviewedAt ? dayTime(car.reviewedAt) : 'Not yet'],
    ['Condition', CONDITIONS[car.condition] ?? car.condition],
    ['Mileage', `${car.mileageKm.toLocaleString()} km`],
    ['Previous owners', car.previousOwners],
    ['Customs duty', car.customDutyPaid ? 'Seller says paid' : 'Not paid'],
    ['Added', dayTime(car.createdAt)],
    ['Calls and messages', `${car.calls} and ${car.messages}`],
  ];
  if (car.vin) facts.splice(2, 0, ['VIN', <code>{car.vin}</code>]);
  if (car.status !== 'sold') facts.push([car.status === 'expired' ? 'Ended' : 'Ends', dayTime(car.expiresAt)]);
  return (
    <div className="columns">
      <section className="card"><h2>Car</h2><Facts items={facts} /></section>
      <section className="card">
        <h2>Seller</h2>
        <Facts items={[
          ['Name', <Link to={`/users/${car.seller.id}`}>{car.seller.fullName}</Link>],
          ['Phone', <a href={`tel:${car.seller.phone}`}>{car.seller.phone}</a>],
          ['Email', car.seller.email],
          ['Account', car.seller.suspended ? <Chip tone="bad">Suspended</Chip> : <Chip tone="good">Active</Chip>],
        ]} />
      </section>
    </div>
  );
}

export function CarPage({ onChange }: { onChange: () => void }) {
  const { id } = useParams();
  const can = useCan();
  const query = useApi<{ car: Car }>(`/cars/${id}`);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');
  const act = async (action: string, body = {}) => {
    await api(`/cars/${id}/${action}`, body);
    query.reload();
    onChange();
  };
  const click = (action: string) => {
    setError('');
    act(action).catch((err: Error) => setError(err.message));
  };

  return (
    <Loaded query={query}>
      {({ car }) => (
        <>
          <Link className="back" to="/cars">← All cars</Link>
          <PageTitle title={car.name} note={`${naira(car.priceNaira)} in ${[car.area, car.lga, car.state].filter(Boolean).join(', ')}`}>
            {can('cars.moderate') && (
              <div className="actions">
                {!car.reviewedAt && <button className="btn" onClick={() => click('check')}><Check size={17} aria-hidden />Approve</button>}
                {car.removedAt
                  ? <button className="btn primary" onClick={() => click('restore')}><Undo2 size={17} aria-hidden />Put back on CarBank</button>
                  : <button className="btn danger" onClick={() => setRemoving(true)}><Trash2 size={17} aria-hidden />Remove</button>}
              </div>
            )}
          </PageTitle>
          {error && <ErrorNote>{error}</ErrorNote>}
          {car.removedReason && <p className="notice bad"><strong>Removed:</strong> {car.removedReason}</p>}
          <CarVideos car={car} />
          <CarFacts car={car} />
          {removing && (
            <RemoveDialog
              title={`Remove ${car.name}?`} onClose={() => setRemoving(false)}
              onRemove={async (reason) => { await act('remove', { reason }); setRemoving(false); }}
            />
          )}
        </>
      )}
    </Loaded>
  );
}

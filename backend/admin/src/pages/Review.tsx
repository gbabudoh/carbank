import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, SkipForward, Trash2 } from 'lucide-react';
import { api, naira, useApi } from '../api';
import { ErrorNote, Loaded, PageTitle, RemoveDialog } from '../ui';
import { CarFacts, CarVideos } from './Cars';
import type { Car } from './Cars';

/** Goes through waiting cars one at a time, longest wait first. */
export default function Review({ onChange }: { onChange: () => void }) {
  const [after, setAfter] = useState('');
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const query = useApi<{ car: Car | null; left: number }>(`/cars/next${after && `?after=${after}`}`);

  const next = (id: string) => {
    window.scrollTo(0, 0);
    setError('');
    setAfter(id);
  };
  const approve = async (car: Car) => {
    setBusy(true);
    try {
      await api(`/cars/${car.id}/check`, {});
      onChange();
      next(car.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Loaded query={query}>
      {({ car, left }) => (car ? (
        <div key={car.id}>
          <PageTitle title={car.name} note={`${naira(car.priceNaira)} in ${[car.lga, car.state].filter(Boolean).join(', ')}`}>
            <span className="count big">{left} to check</span>
          </PageTitle>
          {error && <ErrorNote>{error}</ErrorNote>}
          <CarVideos car={car} />
          <CarFacts car={car} />
          <div className="review-bar">
            <button className="btn" onClick={() => next(car.id)}><SkipForward size={17} aria-hidden />Skip for now</button>
            <span className="spacer" />
            <button className="btn danger" onClick={() => setRemoving(true)}><Trash2 size={17} aria-hidden />Remove</button>
            <button className="btn primary" disabled={busy || query.loading} onClick={() => approve(car)}>
              <Check size={17} aria-hidden />Approve
            </button>
          </div>
          {removing && (
            <RemoveDialog
              title={`Remove ${car.name}?`} onClose={() => setRemoving(false)}
              onRemove={async (reason) => {
                await api(`/cars/${car.id}/remove`, { reason });
                setRemoving(false);
                onChange();
                next(car.id);
              }}
            />
          )}
        </div>
      ) : (
        <>
          <PageTitle title="Review cars" />
          <section className="card finished">
            <CheckCircle2 size={44} aria-hidden />
            {left === 0 ? (
              <><h2>All done</h2><p>Every live car has been checked.</p></>
            ) : (
              <>
                <h2>You reached the end</h2>
                <p>{left} skipped {left === 1 ? 'car is' : 'cars are'} still waiting.</p>
                <button className="btn primary" onClick={() => next('')}>Go through them again</button>
              </>
            )}
            <Link to="/cars">See all cars</Link>
          </section>
        </>
      ))}
    </Loaded>
  );
}

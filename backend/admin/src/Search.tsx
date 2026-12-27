import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, naira } from './api';
import type { CarRow, PaymentRow } from './api';
import { Initials, Thumb } from './ui';

interface Found {
  cars: CarRow[];
  users: { id: string; fullName: string; email: string }[];
  payments: PaymentRow[];
}

/** Finds any car, person or payment from any page. */
export default function SearchEverything() {
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found | 'failed' | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { key } = useLocation();
  const q = text.trim();

  useEffect(() => { setOpen(false); setText(''); }, [key]);
  useEffect(() => {
    setFound(null);
    if (q.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      api<Found>(`/search?q=${encodeURIComponent(q)}`)
        .then((r) => { if (current) setFound(r); }, () => { if (current) setFound('failed'); });
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [q]);
  useEffect(() => {
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const slash = (e: KeyboardEvent) => {
      if (e.key !== '/' || (e.target as Element).matches('input, textarea, select')) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', slash);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', slash);
    };
  }, []);

  const none = found && found !== 'failed' && !found.cars.length && !found.users.length && !found.payments.length;
  return (
    <div
      className="search-all" ref={box}
      onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); input.current?.blur(); } }}
    >
      <span className="with-icon">
        <Search size={17} aria-hidden />
        <input
          ref={input} type="search" value={text} placeholder="Search everything" aria-label="Search cars, users and payments"
          onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        />
        <kbd>/</kbd>
      </span>
      {open && q.length >= 2 && (
        <div className="results" aria-live="polite">
          {!found && <p>Searching...</p>}
          {found === 'failed' && <p>Search did not work. Please try again.</p>}
          {none && <p>Nothing found for "{q}".</p>}
          {found && found !== 'failed' && (
            <>
              {found.cars.length > 0 && <h3>Cars</h3>}
              {found.cars.map((c) => (
                <Link key={c.id} to={`/cars/${c.id}`}><Thumb url={c.video} /><span className="stack"><b>{c.name}</b><small>{naira(c.priceNaira)}, {c.seller.fullName}</small></span></Link>
              ))}
              {found.users.length > 0 && <h3>Users</h3>}
              {found.users.map((u) => (
                <Link key={u.id} to={`/users/${u.id}`}><Initials name={u.fullName} /><span className="stack"><b>{u.fullName}</b><small>{u.email}</small></span></Link>
              ))}
              {found.payments.length > 0 && <h3>Payments</h3>}
              {found.payments.map((p) => (
                <Link key={p.id} to={`/payments?q=${encodeURIComponent(p.reference)}`}><Initials name={p.user.fullName} /><span className="stack"><b>{naira(p.naira)}, {p.paid ? 'paid' : 'not completed'}</b><small>{p.user.fullName}</small></span></Link>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

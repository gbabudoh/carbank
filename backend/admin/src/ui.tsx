import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CarFront, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import type { CarStatus, Me, Page, Permission } from './api';
import { download, useApi } from './api';

export const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext)!;
export const useCan = () => {
  const me = useMe();
  return (permission: Permission) => me.permissions.includes(permission);
};

type Tone = 'good' | 'warn' | 'bad' | 'quiet';
export const Chip = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={`chip ${tone}`}>{children}</span>
);

const CAR_STATUS: Record<CarStatus, [Tone, string]> = {
  live: ['good', 'Live'],
  hidden: ['bad', 'Hidden, seller suspended'],
  removed: ['bad', 'Removed'],
  unpaid: ['warn', 'Not paid'],
  sold: ['quiet', 'Sold'],
  expired: ['quiet', 'Expired'],
};
export const CarChip = ({ status }: { status: CarStatus }) => (
  <Chip tone={CAR_STATUS[status][0]}>{CAR_STATUS[status][1]}</Chip>
);

export function PageTitle({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} | CarBank Admin`; }, [title]);
  return (
    <header className="page-title">
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {children}
    </header>
  );
}

export const ErrorNote = ({ children }: { children: ReactNode }) => (
  <p className="error" role="alert">{children}</p>
);

export function Loaded<T>({ query, children }: {
  query: { data?: T; error?: string; loading: boolean; reload: () => void };
  children: (data: T) => ReactNode;
}) {
  if (query.data) return <div className={query.loading ? 'stale' : undefined}>{children(query.data)}</div>;
  if (query.error) {
    return (
      <div className="empty">
        <ErrorNote>{query.error}</ErrorNote>
        <button className="btn" onClick={query.reload}>Try again</button>
      </div>
    );
  }
  return <p className="empty">Loading...</p>;
}

export interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
  right?: boolean;
}

interface Selection {
  ids: Set<string>;
  set: (ids: Set<string>) => void;
}

export function Table<T extends { id: string }>({ rows, columns, empty, selection, nameOf }: {
  rows: T[]; columns: Column<T>[]; empty: string;
  selection?: Selection;
  /** What a tick box selects, for screen readers. */
  nameOf?: (row: T) => string;
}) {
  const all = selection && rows.length > 0 && rows.every((r) => selection.ids.has(r.id));
  const toggle = (id: string) => {
    const next = new Set(selection!.ids);
    if (!next.delete(id)) next.add(id);
    selection!.set(next);
  };
  if (rows.length === 0) return <p className="empty">{empty}</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {selection && (
              <th className="tick">
                <input
                  type="checkbox" checked={all} aria-label="Select all on this page"
                  onChange={() => selection.set(new Set(all ? [] : rows.map((r) => r.id)))}
                />
              </th>
            )}
            {columns.map((c) => <th key={c.label} className={c.right ? 'right' : undefined}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={selection?.ids.has(row.id) ? 'selected' : undefined}>
              {selection && (
                <td className="tick">
                  <input
                    type="checkbox" checked={selection.ids.has(row.id)} onChange={() => toggle(row.id)}
                    aria-label={`Select ${nameOf?.(row) ?? row.id}`}
                  />
                </td>
              )}
              {columns.map((c) => (
                <td key={c.label} data-label={c.label} className={c.right ? 'right' : undefined}>{c.cell(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DownloadButton({ path }: { path: string }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready');
  return (
    <button
      className="btn" disabled={state === 'busy'}
      onClick={() => {
        setState('busy');
        download(path).then(() => setState('ready'), () => setState('failed'));
      }}
    >
      <Download size={16} aria-hidden />
      {state === 'busy' ? 'Preparing...' : state === 'failed' ? 'Failed, try again' : 'Download'}
    </button>
  );
}

/**
 * A searchable, paged list. Search, filters and page live in the address, so
 * Back works and a view can be shared with a colleague.
 */
export function List<T extends { id: string }, Extra = unknown>({
  path, search, filters, columns, empty, exportable, bulk, nameOf, controls, summary,
}: {
  path: string;
  search: string;
  filters?: Record<string, string>;
  columns: Column<T>[];
  empty: string;
  exportable?: boolean;
  /** Buttons for the ticked rows. Call `done` after changing them. */
  bulk?: (ids: string[], done: (message: string) => void) => ReactNode;
  nameOf?: (row: T) => string;
  controls?: (value: (name: string) => string, change: (next: Record<string, string>) => void) => ReactNode;
  summary?: (data: Page<T> & Extra) => ReactNode;
}) {
  const [params, setParams] = useSearchParams();
  const value = (name: string) => params.get(name) ?? '';
  const q = value('q');
  const filter = value('filter');
  const [text, setText] = useState(q);
  const [ids, setIds] = useState(new Set<string>());
  const [message, setMessage] = useState('');
  useEffect(() => setText(q), [q]);
  // Never keep rows ticked that are no longer on screen
  useEffect(() => { setIds(new Set()); setMessage(''); }, [params]);

  const change = (next: Record<string, string>) => {
    // Anything but turning the page starts again from the first page
    const merged = { ...Object.fromEntries(params), page: '', ...next };
    setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v)));
  };
  const query = useApi<Page<T> & Extra>(`${path}?${params}`);
  const done = (text: string) => { setIds(new Set()); setMessage(text); query.reload(); };

  return (
    <>
      <div className="toolbar">
        <form onSubmit={(e) => { e.preventDefault(); change({ q: text.trim() }); }} role="search">
          <span className="with-icon">
            <Search size={16} aria-hidden />
            <input
              type="search" value={text} placeholder={search} aria-label={search}
              onChange={(e) => { setText(e.target.value); if (!e.target.value) change({ q: '' }); }}
            />
          </span>
          <button className="btn">Search</button>
        </form>
        {controls?.(value, change)}
        <span className="spacer" />
        {exportable && <DownloadButton path={`${path}/export?${params}`} />}
      </div>
      {filters && (
        <div className="filters" role="group" aria-label="Show">
          {Object.entries({ '': 'All', ...filters }).map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => change({ filter: key })}>{label}</button>
          ))}
        </div>
      )}
      {message && <p className="notice good" role="status">{message}</p>}
      <Loaded query={query}>
        {(data) => (
          <>
            {summary?.(data)}
            <section className="card flush">
              {ids.size > 0 && (
                <div className="bulk">
                  <strong>{ids.size} selected</strong>
                  {bulk?.([...ids], done)}
                  <button className="link" onClick={() => setIds(new Set())}>Clear</button>
                </div>
              )}
              <Table
                rows={data.rows} columns={columns} empty={empty} nameOf={nameOf}
                selection={bulk && { ids, set: setIds }}
              />
              {data.total > 0 && (
                <footer className="pager">
                  <span>{(data.page - 1) * data.pageSize + 1} to {Math.min(data.page * data.pageSize, data.total)} of {data.total}</span>
                  <span className="spacer" />
                  <button className="btn" disabled={data.page === 1} onClick={() => change({ page: String(data.page - 1) })}>
                    <ChevronLeft size={16} aria-hidden />Previous
                  </button>
                  <button
                    className="btn" disabled={data.page * data.pageSize >= data.total}
                    onClick={() => change({ page: String(data.page + 1) })}
                  >
                    Next<ChevronRight size={16} aria-hidden />
                  </button>
                </footer>
              )}
            </section>
          </>
        )}
      </Loaded>
    </>
  );
}

/** A still from a car's video. Loads only once it is on screen. */
export function Thumb({ url }: { url: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<'waiting' | 'loading' | 'ready' | 'failed'>('waiting');
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      setState('loading');
    });
    watcher.observe(ref.current!);
    return () => watcher.disconnect();
  }, []);
  return (
    <span className="thumb" ref={ref} aria-hidden>
      {state !== 'ready' && <CarFront size={20} />}
      {(state === 'loading' || state === 'ready') && (
        <video
          // Half a second in, as many videos open on a black frame
          src={`${url}#t=0.5`} muted playsInline preload="metadata" tabIndex={-1}
          onLoadedData={() => setState('ready')} onError={() => setState('failed')}
        />
      )}
    </span>
  );
}

export const Initials = ({ name }: { name: string }) => (
  <span className="initials" aria-hidden>
    {name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
  </span>
);

/** A pop-up form. `onSubmit` may throw; its message is shown and the form stays open. */
export function Dialog({ title, submit, danger, onSubmit, onClose, children }: {
  title: string;
  submit: string;
  danger?: boolean;
  onSubmit: (form: FormData) => Promise<unknown>;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(new FormData(e.currentTarget));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title">
      <form onSubmit={send}>
        <h2 id="dialog-title">{title}</h2>
        {children}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="actions">
          <button type="button" className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Saving...' : submit}</button>
        </div>
      </form>
    </dialog>
  );
}

export const ReasonField = ({ hint }: { hint: string }) => (
  <label className="field">
    Reason
    <textarea name="reason" rows={3} minLength={5} maxLength={300} required autoFocus />
    <small>{hint}</small>
  </label>
);

export function RemoveDialog({ title, onRemove, onClose }: {
  title: string; onRemove: (reason: string) => Promise<unknown>; onClose: () => void;
}) {
  return (
    <Dialog title={title} submit="Remove" danger onClose={onClose} onSubmit={(f) => onRemove(String(f.get('reason')))}>
      <p>Buyers will no longer see it. You can put it back later.</p>
      <ReasonField hint="The seller will see this in My Cars." />
    </Dialog>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="facts">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

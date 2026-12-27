import { useCallback, useRef, useState } from 'react';

interface Page<T> {
  listings: T[];
  total: number;
  hasMore: boolean;
}

/** Loads a list one page at a time as the user scrolls. */
export function usePagedList<T extends { id: string }>(load: (page: number) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const next = useRef<number | null>(1);
  // Answers to an older request are dropped once a newer one has started
  const latest = useRef(0);
  const busy = useRef(false);

  const fetchPage = useCallback(async (page: number) => {
    const request = ++latest.current;
    busy.current = true;
    setLoading(true);
    setError('');
    try {
      const data = await load(page);
      if (request !== latest.current) return;
      next.current = data.hasMore ? page + 1 : null;
      setTotal(data.total);
      setItems((prev) => {
        if (page === 1) return data.listings;
        // A car added meanwhile shifts the pages, which can repeat one
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...data.listings.filter((i) => !seen.has(i.id))];
      });
    } catch (err: any) {
      if (request !== latest.current) return;
      setError(err?.response?.data?.error ?? 'Could not load cars. Check your connection.');
    } finally {
      if (request === latest.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, [load]);

  const reload = useCallback(() => fetchPage(1), [fetchPage]);
  /** Empties the list and ignores any answer still on its way. */
  const reset = useCallback(() => {
    latest.current++;
    busy.current = false;
    next.current = null;
    setItems([]);
    setTotal(0);
    setError('');
    setLoading(true);
  }, []);
  const loadMore = useCallback(() => {
    if (!busy.current && next.current !== null) fetchPage(next.current);
  }, [fetchPage]);

  return { items, total, loading, error, reload, loadMore, reset };
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const daysAgo = (d: Date) => Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** "Today", "Yesterday", or the date */
export function dayName(iso: string) {
  const d = new Date(iso);
  const ago = daysAgo(d);
  if (ago <= 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(!thisYear && { year: 'numeric' }) });
}

/** The time for today's messages, the day for older ones */
export const shortTime = (iso: string) => {
  const day = dayName(iso);
  return day === 'Today' ? clock(iso) : day;
};

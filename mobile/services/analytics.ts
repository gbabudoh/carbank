import { GA_ID } from '../constants/config';

// Website half: Google Analytics. Phones use analytics.native.ts.
// Neither is ever told who the visitor is.

export type AnalyticsEvent =
  | 'login'
  | 'sign_up'
  | 'list_car'
  | 'send_message'
  | 'start_video_call';

type Gtag = (...args: unknown[]) => void;

let gtag: Gtag | null = null;

function start(): Gtag {
  const w = window as unknown as { dataLayer: unknown[] };
  w.dataLayer = w.dataLayer || [];
  // Google's script only understands the real `arguments` object
  const send: Gtag = function () {
    w.dataLayer.push(arguments);
  };
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(script);

  send('js', new Date());
  return send;
}

export function trackScreen(name: string, path: string) {
  if (!GA_ID || typeof window === 'undefined') return;

  // Only the first page can carry campaign tags. The payment page's address
  // holds a payment link, so what follows its "?" is never sent.
  const first = !gtag;
  const query = first && path !== '/payment' ? window.location.search : '';
  const page = { page_title: name, page_location: window.location.origin + path + query };

  if (!gtag) gtag = start();
  gtag('set', page);
  if (first) {
    gtag('config', GA_ID, {
      ...page,
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
  }
  gtag('event', 'page_view', page);
}

export function trackEvent(event: AnalyticsEvent, method?: string) {
  gtag?.('event', event, method ? { method } : {});
}

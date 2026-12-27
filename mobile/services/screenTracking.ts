import { useEffect } from 'react';
import { usePathname, useSegments } from 'expo-router';
import { trackScreen } from './analytics';

const NAMES: Record<string, string> = {
  '(auth)/login': 'Sign in',
  '(auth)/register': 'Register',
  '(auth)/finish': 'Finish sign-up',
  '(tabs)': 'Home',
  '(tabs)/search': 'Search',
  '(tabs)/sell': 'Sell',
  '(tabs)/inbox': 'Inbox',
  '(tabs)/profile': 'Profile',
  'listing/[id]': 'Car details',
  'dealer/[id]': 'Dealer page',
  'my-cars': 'My cars',
  'chat/[listingId]/[userId]': 'Conversation',
  'call/[roomId]': 'Video call',
  payment: 'Payment',
};

/** Tells analytics which screen is open. The start-up redirect is not one. */
export function useScreenTracking() {
  const route = useSegments().join('/');
  const pathname = usePathname();
  // Who is talking to whom stays out of analytics
  const path = pathname.startsWith('/chat/') ? '/chat' : pathname;
  const name = NAMES[route];

  useEffect(() => {
    if (name) trackScreen(name, path);
  }, [name, path]);
}

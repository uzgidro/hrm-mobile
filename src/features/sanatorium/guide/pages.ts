// Which help text belongs to which mobile screen, and which web page (video key) it matches.
import type { TFunction } from 'i18next';

const ROUTES: Record<string, string> = {
  '/sanatorium-arrive': 'arrival', '/sanatorium-doctor': 'desk', '/sanatorium-my-lists': 'lists', '/sanatorium-nurse': 'nurse',
  '/sanatorium-requests': 'requests', '/sanatorium-guests': 'guests', '/sanatorium-guest': 'guest', '/sanatorium-bookings': 'bookings',
  '/sanatorium-stays': 'stays', '/sanatorium-stay': 'stay', '/sanatorium-waitlist': 'waitlist', '/sanatorium-journey': 'journey',
  '/sanatorium-conclusions': 'conclusions', '/sanatorium-rooms': 'rooms', '/sanatorium-housekeeping': 'cleaning', '/sanatorium-transfers': 'transfer',
  '/sanatorium-kitchen': 'kitchen', '/sanatorium-menu': 'menu', '/sanatorium-diets': 'diet', '/sanatorium-schedule': 'schedule',
  '/sanatorium-services': 'orders', '/sanatorium-packages': 'catalog', '/sanatorium-seasons': 'catalog', '/sanatorium-quote': 'catalog',
  '/sanatorium-orgs': 'documents', '/sanatorium-doc-templates': 'documents', '/sanatorium-territory': 'places', '/sanatorium-location': 'places',
  '/sanatorium-info': 'places', '/sanatorium-broadcasts': 'broadcasts', '/sanatorium-feedback': 'feedback', '/sanatorium-analytics': 'analytics',
  '/sanatorium-overview': 'home', '/sanatorium-settings': 'settings', '/sanatorium-setup': 'setup', '/sanatorium-appointment': 'visit',
  '/sanatorium-card-scan': 'cardScan', '/sanatorium-scan': 'scan', '/sanatorium-my-guests': 'myGuests', '/sanatorium-care-path': 'carePath',
  '/sanatorium-all': 'all', '/sanatorium-management': 'analytics', '/sanatorium-desk': 'home',
};

export type SanPageKey = string;

/** The page's key, or null outside the sanatorium (the home page is decided by the roles, like the screen itself does). */
export function sanPageKey(pathname: string, roles: string[]): SanPageKey | null {
  const p = pathname.replace(/\/+$/, '');
  if (p === '/sanatorium') {
    if (roles.includes('registrar')) return 'today';
    return roles.length === 1 && roles[0] === 'doctor' ? 'desk' : 'home';
  }
  return ROUTES[p] ?? null;
}

/** The same page on the web: the key videos are attached to there. */
export const WEB_PAGE: Record<string, string> = {
  today: '/sihatgoh', home: '/sihatgoh', arrival: '/sihatgoh/joylashtirish', desk: '/sihatgoh/qabul', lists: '/sihatgoh/royxatlarim',
  nurse: '/sihatgoh/hamshira', requests: '/sihatgoh/sorovlar', guests: '/sihatgoh/mehmonlar', bookings: '/sihatgoh/bronlar',
  waitlist: '/sihatgoh/kutish', journey: '/sihatgoh/yol', conclusions: '/sihatgoh/xulosalar', rooms: '/sihatgoh/xonalar',
  cleaning: '/sihatgoh/tozalash', transfer: '/sihatgoh/transfer', kitchen: '/sihatgoh/oshxona', diet: '/sihatgoh/parhez',
  schedule: '/sihatgoh/muolaja-jadvali', orders: '/sihatgoh/xizmat-buyurtmalari', catalog: '/sihatgoh/katalog', documents: '/sihatgoh/hujjatlar',
  places: '/sihatgoh/hudud', broadcasts: '/sihatgoh/xabarnoma', feedback: '/sihatgoh/baholar', analytics: '/sihatgoh/tahlil', settings: '/sihatgoh/sozlamalar',
};

export const ALL_PAGE_KEYS = Array.from(new Set([...Object.values(ROUTES), 'today', 'home']));

export function sanPageGuide(pathname: string, roles: string[], t: TFunction) {
  const key = sanPageKey(pathname, roles);
  if (!key) return null;
  return {
    key,
    title: t(`sanGuide.page.${key}T`),
    about: t(`sanGuide.page.${key}`),
    steps: t(`sanGuide.page.${key}Steps`).split('\n').filter(Boolean),
  };
}

import { useEffect } from 'react';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { pageTitle } from './pageTitles';
import { screenChanged } from './screen';

/** Mounted once by the root layout; a component of its own, so param changes redraw nothing else. */
export function ScreenLog(): null {
  const pathname = usePathname();
  const { seg } = useGlobalSearchParams<{ seg?: string }>();
  useEffect(() => {
    screenChanged(pathname, pageTitle(pathname, seg));
  }, [pathname, seg]);
  return null;
}

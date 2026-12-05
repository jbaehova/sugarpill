import { useEffect, useState } from 'react';

export type Route = 'intro' | 'vote' | 'guess' | 'done' | 'tally' | 'create';
const ROUTES: Route[] = ['intro', 'vote', 'guess', 'done', 'tally', 'create'];

export function readRoute(): Route | null {
  const h = location.hash.replace(/^#\/?/, '');
  return (ROUTES as string[]).includes(h) ? (h as Route) : null;
}

/** Hash routing: works from file:// with no server. */
export function navigate(route: Route) {
  if (readRoute() === route) return;
  location.hash = `#${route}`;
  window.scrollTo(0, 0);
}

export function useRoute(): Route | null {
  const [route, setRoute] = useState<Route | null>(readRoute);
  useEffect(() => {
    const on = () => setRoute(readRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

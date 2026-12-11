// The page's addresses, after the #, so that the browser's back button and a reload work: the library, the play tab,
// #/play, the frame tab, #/frame, and the grading page of a quilt, #/grade/<id>. Used by useRoute, and by what links
// to them.

export type Route = { page: 'library' } | { page: 'play' } | { page: 'frame' } | { page: 'grade'; id: string };

export function parseRoute(hash: string): Route {
  if (hash === '#/play') return { page: 'play' };
  if (hash === '#/frame') return { page: 'frame' };
  const match = /^#\/grade\/([^/]+)$/.exec(hash);
  if (!match) return { page: 'library' };
  try {
    return { page: 'grade', id: decodeURIComponent(match[1]) };
  } catch {
    return { page: 'library' }; // Not one of our addresses.
  }
}

export function formatRoute(route: Route): string {
  if (route.page === 'play') return '#/play';
  if (route.page === 'frame') return '#/frame';
  return route.page === 'grade' ? `#/grade/${encodeURIComponent(route.id)}` : '#/';
}

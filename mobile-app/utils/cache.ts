import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * A small in-memory cache for screen data, so a screen that has been opened
 * once shows its last data at once when it is opened again and quietly fetches
 * the fresh copy behind it ("stale while revalidate").
 *
 * Without it every tab switch remounted the screen and showed a spinner until
 * the server answered, which is what made the whole app feel slow even though
 * each request is quick.
 *
 * Memory only, never written to the phone: a family phone is shared between a
 * parent and their children, and the cache is emptied whenever the person
 * changes (`clearCache`, called on every new session and on logout).
 */

/** Keys for the family screens, shared by the screens and the prefetching. */
export const KID_HOME = 'family/kid/home';
export const KID_STORE = 'family/kid/store';
export const KID_PROFILE = 'family/kid/profile';
export const KID_VOLUNTEER = 'family/kid/volunteer';
export const FAMILY_CHILDREN = 'family/children';
export const FAMILY_INBOX = 'family/inbox';
export const childInterestsKey = (id: string) => `family/children/${id}/interests`;

type Entry = { data: unknown; at: number };

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();
// Bumped by clearCache, so a request that started for the previous person
// cannot write its answer into the next person's cache.
let generation = 0;

function notify(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

export function clearCache() {
  generation += 1;
  const keys = [...store.keys()];
  store.clear();
  inflight.clear();
  latest.clear();
  keys.forEach(notify);
}

/** The cached value for a key, if there is one. */
export function peek<T>(key: string): T | undefined {
  return store.get(key)?.data as T | undefined;
}

/**
 * Fetches and caches a key. A call already on the way is shared rather than
 * repeated -- unless `fresh` is set, which is for right after a change (a
 * purchase, a quest marked done): a request that started before the change
 * would bring back the old figures.
 */
const latest = new Map<string, number>();
let seq = 0;
export function fetchCached<T>(key: string, fetcher: () => Promise<T>, fresh = false): Promise<T> {
  const running = inflight.get(key);
  if (running && !fresh) return running as Promise<T>;
  const gen = generation;
  const mine = ++seq;
  latest.set(key, mine);
  const p = fetcher()
    .then((data) => {
      // Only the newest request for a key may write it, so a slow older answer
      // never replaces a newer one.
      if (gen === generation && latest.get(key) === mine) {
        store.set(key, { data, at: Date.now() });
        notify(key);
      }
      return data;
    })
    .finally(() => {
      if (inflight.get(key) === p) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

/** Warms a screen's data before it is opened. Does nothing if it is already cached. */
export function prefetch<T>(key: string, fetcher: () => Promise<T>) {
  if (store.has(key) || inflight.has(key)) return;
  fetchCached(key, fetcher).catch(() => {});
}

/** Puts a value into the cache directly, e.g. a fresher copy a mutation returned. */
export function setCached<T>(key: string, data: T) {
  store.set(key, { data, at: Date.now() });
  notify(key);
}

function subscribe(key: string, fn: () => void) {
  let set = listeners.get(key);
  if (!set) { set = new Set(); listeners.set(key, set); }
  set.add(fn);
  return () => { set?.delete(fn); };
}

/**
 * A screen's data: whatever is cached now (possibly undefined on a first
 * visit), refreshed from the server every time the screen mounts.
 *
 * `error` is set only when there is nothing cached to show; a failed
 * background refresh keeps the last good data on screen.
 */
export function useCached<T>(key: string, fetcher: () => Promise<T>) {
  const fetcherRef = useRef(fetcher);
  useEffect(() => { fetcherRef.current = fetcher; });

  const data = useSyncExternalStore(
    useCallback((fn: () => void) => subscribe(key, fn), [key]),
    () => peek<T>(key),
    () => peek<T>(key),
  );
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(
    (fresh = true) => fetchCached(key, () => fetcherRef.current(), fresh)
      .then((d) => { setFailed(false); return d; })
      .catch((e) => { setFailed(true); throw e; }),
    [key],
  );

  // On opening, share a request that is already on the way (a prefetch, say).
  useEffect(() => { refresh(false).catch(() => {}); }, [refresh]);

  return { data, refresh, error: failed && data === undefined };
}

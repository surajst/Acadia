import { useEffect, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import { getMyAccess, type AccessLevel } from '../services/api';

/**
 * Which of the school's menu items the signed-in staff member may use, as the
 * admin set them in Roles & permissions on the web.
 *
 * <p>Fetched once per sign-in and shared by every screen that asks. Until the
 * answer arrives -- and if it never does -- everything counts as allowed: the
 * server still refuses what is off, so guessing "allowed" costs one refused
 * screen, while guessing "off" would hide a teacher's whole day over a slow
 * network.
 */
type Levels = Record<string, AccessLevel>;

let cache: { token: string | null; levels: Levels | null; pending: Promise<Levels> | null } = {
  token: null, levels: null, pending: null,
};

function load(token: string | null): Promise<Levels> {
  if (cache.token === token && cache.levels) return Promise.resolve(cache.levels);
  if (cache.token === token && cache.pending) return cache.pending;
  cache = { token, levels: null, pending: null };
  cache.pending = getMyAccess()
    .then((body) => {
      const levels = body?.features ?? {};
      if (cache.token === token) cache.levels = levels;
      return levels;
    })
    .catch(() => ({} as Levels))
    .finally(() => {
      if (cache.token === token) cache.pending = null;
    });
  return cache.pending;
}

/** True unless the school has turned this item off for the person signed in. */
export function allows(levels: Levels | null, featureKey: string): boolean {
  if (!levels) return true;
  const level = levels[featureKey];
  return level === undefined || level !== 'NONE';
}

export function useFeatureAccess() {
  const { userToken } = useAuth();
  // Kept with the token it belongs to, so after a sign-out or a switch of
  // account the last person's answer is never used for the next.
  const [state, setState] = useState<{ token: string | null; levels: Levels | null }>(() => ({
    token: userToken, levels: cache.token === userToken ? cache.levels : null,
  }));

  useEffect(() => {
    if (!userToken) return;
    let live = true;
    void load(userToken).then((levels) => { if (live) setState({ token: userToken, levels }); });
    return () => { live = false; };
  }, [userToken]);

  const levels = userToken && state.token === userToken ? state.levels : null;
  return {
    loaded: levels !== null,
    can: (featureKey: string) => allows(levels, featureKey),
  };
}

import { useEffect, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import { getParentDailyReport } from '../services/api';

/**
 * Whether the signed-in parent has a child in a nursery class, so the wheel
 * offers "Daily report". Asked once per sign-in and shared.
 *
 * <p>Hidden until the answer arrives, the opposite of the staff access check:
 * a parent of a Class 7 child opening an empty nursery screen is worse than a
 * nursery parent seeing the button a moment late.
 */
let cache: { token: string | null; value: boolean | null; pending: Promise<boolean> | null } = {
  token: null, value: null, pending: null,
};

function load(token: string): Promise<boolean> {
  if (cache.token === token && cache.value !== null) return Promise.resolve(cache.value);
  if (cache.token === token && cache.pending) return cache.pending;
  cache = { token, value: null, pending: null };
  cache.pending = getParentDailyReport()
    .then((view) => {
      const value = !!view?.available;
      if (cache.token === token) cache.value = value;
      return value;
    })
    .catch(() => false)
    .finally(() => {
      if (cache.token === token) cache.pending = null;
    });
  return cache.pending;
}

export function useDailyReportAvailable(enabled: boolean): boolean {
  const { userToken } = useAuth();
  const [state, setState] = useState<{ token: string | null; value: boolean }>(() => ({
    token: userToken, value: cache.token === userToken && cache.value === true,
  }));

  useEffect(() => {
    if (!enabled || !userToken) return;
    let live = true;
    void load(userToken).then((value) => { if (live) setState({ token: userToken, value }); });
    return () => { live = false; };
  }, [enabled, userToken]);

  return enabled && state.token === userToken && state.value;
}

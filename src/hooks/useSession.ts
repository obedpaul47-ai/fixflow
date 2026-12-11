import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getCurrentSession, subscribeToSession } from '../services/authService';

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    getCurrentSession()
      .then((currentSession) => {
        if (active) setSession(currentSession);
      })
      .catch((error) => {
        console.error('Failed to restore session:', error);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    const unsubscribe = subscribeToSession(setSession);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return { session, ready };
}

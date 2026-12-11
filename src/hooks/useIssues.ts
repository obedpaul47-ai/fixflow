import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Issue } from '../types/issue';
import { supabase } from '../supabase';
import { fetchIssues } from '../services/issueService';

export function useIssues(session: Session | null, view: string) {
  const [issues, setIssues] = useState<Issue[]>([]);

  const load = useCallback(async () => {
    try {
      setIssues(await fetchIssues());
    } catch (error) {
      console.error('Failed to load issues:', error instanceof Error ? error.message : error);
    }
  }, []);

  useEffect(() => {
    if (session) void load();
  }, [session, view, load]);

  useEffect(() => {
    if (!session) return;
    const channel = supabase
      .channel('fixflow-live-issues')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'issues' }, () => {
        void load();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [session, load]);

  return { issues, load };
}

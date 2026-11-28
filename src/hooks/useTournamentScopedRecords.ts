import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

interface RecordsSnapshot<T> {
  scopeKey: string | null;
  records: T[];
}

interface ScopedError {
  scopeKey: string;
  message: string;
}

export function useTournamentScopedRecords<T>(
  tournamentId: string | null,
  loadRecords: (id: string) => Promise<T[]>,
  resourceName: string
) {
  const { status, user, profileState, role } = useAuth();
  const scopeKey =
    status === 'authenticated' &&
    profileState === 'ready' &&
    user?.id &&
    role &&
    tournamentId
      ? `${user.id}:${role}:${tournamentId}`
      : null;
  const [snapshot, setSnapshot] = useState<RecordsSnapshot<T>>({
    scopeKey: null,
    records: [],
  });
  const [loadingScopeKey, setLoadingScopeKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<ScopedError | null>(null);
  const requestIdRef = useRef(0);
  const activeScopeRef = useRef(scopeKey);

  useEffect(() => {
    activeScopeRef.current = scopeKey;
  }, [scopeKey]);

  const refresh = useCallback(async () => {
    if (!scopeKey || !tournamentId || activeScopeRef.current !== scopeKey) {
      return;
    }

    const requestId = ++requestIdRef.current;
    setLoadingScopeKey(scopeKey);
    setErrorState(null);
    try {
      const records = await loadRecords(tournamentId);
      if (requestId === requestIdRef.current && activeScopeRef.current === scopeKey) {
        setSnapshot({ scopeKey, records });
      }
    } catch (error) {
      if (requestId === requestIdRef.current && activeScopeRef.current === scopeKey) {
        setErrorState({
          scopeKey,
          message: error instanceof Error
            ? error.message
            : `Unable to load ${resourceName}.`,
        });
      }
    } finally {
      if (requestId === requestIdRef.current && activeScopeRef.current === scopeKey) {
        setLoadingScopeKey(null);
      }
    }
  }, [loadRecords, resourceName, scopeKey, tournamentId]);

  useEffect(() => {
    if (!scopeKey || !tournamentId) return;
    const channel = supabase.channel(`nvsport-${resourceName}-${tournamentId}`);
    if (resourceName === 'courts') {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'courts' }, () => void refresh());
    } else if (resourceName === 'teams') {
      channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'teams' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'team_players' }, () => void refresh());
    }
    channel.subscribe((channelStatus) => {
      if (channelStatus === 'SUBSCRIBED') void refresh();
    });
    return () => { void supabase.removeChannel(channel); };
  }, [resourceName, scopeKey, tournamentId, refresh]);

  useEffect(() => {
    if (!scopeKey || !tournamentId) {
      requestIdRef.current += 1;
      return;
    }

    const requestId = ++requestIdRef.current;
    const requestedScope = scopeKey;
    void loadRecords(tournamentId)
      .then((records) => {
        if (
          requestId === requestIdRef.current &&
          activeScopeRef.current === requestedScope
        ) {
          setSnapshot({ scopeKey: requestedScope, records });
          setErrorState(null);
        }
      })
      .catch((error: unknown) => {
        if (
          requestId === requestIdRef.current &&
          activeScopeRef.current === requestedScope
        ) {
          setErrorState({
            scopeKey: requestedScope,
            message: error instanceof Error
              ? error.message
              : `Unable to load ${resourceName}.`,
          });
        }
      })
      .finally(() => {
        if (
          requestId === requestIdRef.current &&
          activeScopeRef.current === requestedScope
        ) {
          setLoadingScopeKey(null);
        }
      });
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadRecords, resourceName, scopeKey, tournamentId]);

  const isAuthLoading =
    status === 'loading' ||
    (status === 'authenticated' && profileState === 'loading');

  return {
    records: scopeKey && snapshot.scopeKey === scopeKey ? snapshot.records : [],
    loading:
      isAuthLoading ||
      Boolean(
        scopeKey &&
          (snapshot.scopeKey !== scopeKey || loadingScopeKey === scopeKey)
      ),
    error: scopeKey && errorState?.scopeKey === scopeKey ? errorState.message : null,
    refresh,
  };
}

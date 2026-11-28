import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { useAuthMock } = vi.hoisted(() => ({ useAuthMock: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: useAuthMock }));

import { useTournamentScopedRecords } from './useTournamentScopedRecords';
import { useScopedAction } from './useScopedAction';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe('useTournamentScopedRecords', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not let an old tournament response overwrite the current account scope', async () => {
    const oldRequest = deferred<string[]>();
    const currentRequest = deferred<string[]>();
    const loadRecords = vi.fn((tournamentId: string) =>
      tournamentId === 'old-tournament' ? oldRequest.promise : currentRequest.promise
    );
    useAuthMock.mockReturnValue({
      status: 'authenticated',
      profileState: 'ready',
      user: { id: 'old-user' },
      role: 'tournament_admin',
    });

    const { result, rerender } = renderHook(
      ({ tournamentId }) => useTournamentScopedRecords(tournamentId, loadRecords, 'teams'),
      { initialProps: { tournamentId: 'old-tournament' as string | null } }
    );
    await waitFor(() => expect(loadRecords).toHaveBeenCalledWith('old-tournament'));

    useAuthMock.mockReturnValue({
      status: 'authenticated',
      profileState: 'ready',
      user: { id: 'new-user' },
      role: 'tournament_admin',
    });
    rerender({ tournamentId: 'new-tournament' });
    await waitFor(() => expect(loadRecords).toHaveBeenCalledWith('new-tournament'));

    await act(async () => {
      oldRequest.resolve(['stale-team']);
      await oldRequest.promise;
    });
    expect(result.current.records).toEqual([]);

    await act(async () => {
      currentRequest.resolve(['current-team']);
      await currentRequest.promise;
    });
    await waitFor(() => expect(result.current.records).toEqual(['current-team']));
  });
});

describe('useScopedAction', () => {
  it('keeps pending state and feedback isolated to the account/tournament scope', () => {
    const { result, rerender } = renderHook(
      ({ scopeKey }) => useScopedAction(scopeKey),
      { initialProps: { scopeKey: 'user-1:admin:tournament-1' } }
    );

    let firstRequestId = 0;
    act(() => {
      firstRequestId = result.current.begin('save');
    });
    expect(result.current.isPending('save')).toBe(true);

    const setOldScopeError = result.current.setError;
    rerender({ scopeKey: 'user-2:admin:tournament-2' });
    expect(result.current.isPending('save')).toBe(false);
    expect(result.current.error).toBeNull();

    act(() => {
      setOldScopeError('old account failure');
    });
    expect(result.current.error).toBeNull();

    act(() => {
      result.current.finish(firstRequestId);
    });
    rerender({ scopeKey: 'user-1:admin:tournament-1' });
    expect(result.current.isPending('save')).toBe(false);
  });
});

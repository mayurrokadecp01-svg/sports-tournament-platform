import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Tournament } from '../types/tournament';
import { PlayerRecord, Team } from '../types/player';
import { Court, Match, MatchStatus } from '../types/match';
import { useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';
import { getCourtsByTournament } from '../services/courtService';
import {
  assignMatchScorer as assignMatchScorerRecord,
  createMatch as createMatchRecord,
  getMatches,
  updateMatch as updateMatchRecord,
  updateMatchAssignments as updateMatchAssignmentsRecord,
  type ScheduleMatchInput,
} from '../services/matchService';
import {
  createTournament as createTournamentRecord,
  deleteTournament as deleteTournamentRecord,
  getTournaments,
  updateTournament as updateTournamentRecord,
  updateTournamentVisibility as updateTournamentVisibilityRecord,
  type TournamentCreateInput,
  type TournamentUpdateInput,
} from '../services/tournamentService';
import { getTeamsByTournament } from '../services/teamService';
import {
  createPlayer as createPlayerRecord,
  deletePlayer as deletePlayerRecord,
  getPlayers,
  updatePlayer as updatePlayerRecord,
  type PlayerCreateInput,
  type PlayerUpdateInput,
} from '../services/playerService';
import { getUsers } from '../services/userService';
import type { ManagedUser } from '../services/userService';

interface TournamentContextType {
  // Tournaments
  tournaments: Tournament[];
  tournamentsLoading: boolean;
  tournamentsError: string | null;
  refreshTournaments: () => Promise<void>;
  addTournament: (tournament: TournamentCreateInput) => Promise<Tournament>;
  updateTournament: (
    id: string,
    updates: TournamentUpdateInput
  ) => Promise<Tournament>;
  updateTournamentVisibility: (id: string, isPublic: boolean) => Promise<Tournament>;
  deleteTournament: (id: string) => Promise<void>;

  // Players
  players: PlayerRecord[];
  playersLoading: boolean;
  playersError: string | null;
  refreshPlayers: () => Promise<void>;
  addPlayer: (player: PlayerCreateInput) => Promise<PlayerRecord>;
  updatePlayer: (id: string, updates: PlayerUpdateInput) => Promise<PlayerRecord>;
  deletePlayer: (id: string) => Promise<void>;

  teams: Team[];
  teamsLoading: boolean;
  teamsError: string | null;

  // Registered users visible to the authenticated database role under RLS.
  users: ManagedUser[];
  usersLoading: boolean;
  usersError: string | null;
  refreshUsers: () => Promise<void>;

  // Database-backed tournament courts.
  courts: Court[];
  courtsLoading: boolean;
  courtsError: string | null;

  // Matches
  matches: Match[];
  matchesLoading: boolean;
  matchesError: string | null;
  refreshMatches: () => Promise<void>;
  scheduleMatch: (match: ScheduleMatchInput) => Promise<void>;
  updateMatch: (id: string, updates: Partial<Match>) => Promise<void>;
  assignScorer: (matchId: string, scorerId: string, scorerName: string) => Promise<void>;
  updateMatchAssignments: (matchId: string, input: { courtId: string | null; scorerId: string | null; scorerName: string | null; status: MatchStatus }) => Promise<void>;
  updateMatchStatus: (matchId: string, status: MatchStatus) => Promise<void>;

}

const TournamentContext = createContext<TournamentContextType | undefined>(undefined);

const sortPlayerRecords = (records: PlayerRecord[]) =>
  [...records].sort((left, right) => left.full_name.localeCompare(right.full_name));

export const TournamentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, user, profileState, role } = useAuth();
  const [storedTournaments, setStoredTournaments] = useState<Tournament[]>([]);
  const [tournamentDataKey, setTournamentDataKey] = useState<string | null>(null);
  const [tournamentsRequestLoading, setTournamentsRequestLoading] = useState(true);
  const [tournamentsError, setTournamentsError] = useState<string | null>(null);
  const [playersSnapshot, setPlayersSnapshot] = useState<{
    accessKey: string | null;
    records: PlayerRecord[];
  }>({ accessKey: null, records: [] });
  const [playerRequestLoadingKey, setPlayerRequestLoadingKey] = useState<string | null>(null);
  const [playerError, setPlayerError] = useState<{ accessKey: string; message: string } | null>(null);
  const [usersSnapshot, setUsersSnapshot] = useState<{
    accessKey: string | null;
    records: ManagedUser[];
  }>({ accessKey: null, records: [] });
  const [userRequestLoadingKey, setUserRequestLoadingKey] = useState<string | null>(null);
  const [userError, setUserError] = useState<{ accessKey: string; message: string } | null>(null);
  const [storedCourts, setStoredCourts] = useState<Court[]>([]);
  const [courtsLoading, setCourtsLoading] = useState(false);
  const [courtsError, setCourtsError] = useState<string | null>(null);
  const [storedTeams, setStoredTeams] = useState<Team[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [teamsError, setTeamsError] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const tournamentRequestRef = useRef(0);
  const playerRequestRef = useRef(0);
  const userRequestRef = useRef(0);
  const matchesRequestRef = useRef(0);
  const canLoadPlayers =
    status === 'authenticated' &&
    profileState === 'ready' &&
    Boolean(user?.id) &&
    role !== null &&
    role !== 'spectator';
  const playerAccessKey = canLoadPlayers ? `${user?.id}:${role}` : null;
  const playerAccessKeyRef = useRef<string | null>(playerAccessKey);
  const userAccessKey = playerAccessKey;
  const userAccessKeyRef = useRef<string | null>(userAccessKey);
  const users =
    userAccessKey && usersSnapshot.accessKey === userAccessKey
      ? usersSnapshot.records
      : [];
  const usersLoading =
    status === 'loading' ||
    (status === 'authenticated' && profileState === 'loading') ||
    Boolean(
      userAccessKey &&
        (usersSnapshot.accessKey !== userAccessKey ||
          userRequestLoadingKey === userAccessKey)
    );
  const usersError =
    userAccessKey && userError?.accessKey === userAccessKey
      ? userError.message
      : null;
  const players =
    playerAccessKey && playersSnapshot.accessKey === playerAccessKey
      ? playersSnapshot.records
      : [];
  const playersLoading =
    status === 'loading' ||
    (status === 'authenticated' && profileState === 'loading') ||
    Boolean(
      playerAccessKey &&
        (playersSnapshot.accessKey !== playerAccessKey ||
          playerRequestLoadingKey === playerAccessKey)
    );
  const playersError =
    playerAccessKey && playerError?.accessKey === playerAccessKey
      ? playerError.message
      : null;
  const tournamentAccessKey =
    status === 'authenticated'
      ? `user:${user?.id ?? ''}`
      : status === 'unauthenticated'
        ? 'anonymous'
        : 'loading';
  const tournaments = useMemo(
    () => (tournamentDataKey === tournamentAccessKey ? storedTournaments : []),
    [storedTournaments, tournamentAccessKey, tournamentDataKey]
  );
  const tournamentsLoading =
    tournamentsRequestLoading || status === 'loading' || tournamentDataKey !== tournamentAccessKey;
  const visibleTournamentIds = new Set(tournaments.map((tournament) => tournament.id));
  const courts = storedCourts.filter((court) => visibleTournamentIds.has(court.tournament_id));
  const teams = storedTeams.filter((team) => visibleTournamentIds.has(team.tournament_id ?? ''));
  const courtsLoadingState = tournamentsLoading || (tournaments.length > 0 && courtsLoading);
  const teamsLoadingState = tournamentsLoading || (tournaments.length > 0 && teamsLoading);

  const refreshMatches = useCallback(async () => {
    const requestId = ++matchesRequestRef.current;
    setMatchesLoading(true);
    setMatchesError(null);
    try {
      const rows = await getMatches();
      if (requestId === matchesRequestRef.current) setMatches(rows);
    } catch (error) {
      if (requestId === matchesRequestRef.current) {
        setMatchesError(error instanceof Error ? error.message : 'Unable to load matches.');
        setMatches([]);
      }
    } finally {
      if (requestId === matchesRequestRef.current) setMatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'loading' || (status === 'authenticated' && profileState === 'loading')) return;
    // Initial database snapshot; state changes here reflect the asynchronous query lifecycle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshMatches();
    const channel = supabase
      .channel('nvsport-match-records')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => void refreshMatches())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_participants' }, () => void refreshMatches())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_games' }, () => void refreshMatches())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'score_events' }, () => void refreshMatches())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'commentaries' }, () => void refreshMatches())
      .subscribe((channelStatus) => {
        if (channelStatus === 'SUBSCRIBED') void refreshMatches();
      });
    return () => {
      matchesRequestRef.current += 1;
      void supabase.removeChannel(channel);
    };
  }, [status, profileState, user?.id, refreshMatches]);

  useEffect(() => {
    let active = true;
    if (!tournaments.length) {
      return;
    }
    // Expose the pending database snapshot while tournament scope changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCourtsLoading(true);
    setCourtsError(null);
    Promise.all(tournaments.map(({ id }) => getCourtsByTournament(id)))
      .then((records) => { if (active) setStoredCourts(records.flat()); })
      .catch((error: unknown) => { if (active) { setStoredCourts([]); setCourtsError(error instanceof Error ? error.message : 'Unable to load courts.'); } })
      .finally(() => { if (active) setCourtsLoading(false); });
    return () => { active = false; };
  }, [tournaments]);

  useEffect(() => {
    let active = true;
    if (!tournaments.length) {
      return;
    }
    // Expose the pending database snapshot while tournament scope changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTeamsLoading(true);
    setTeamsError(null);
    Promise.all(tournaments.map(({ id }) => getTeamsByTournament(id)))
      .then((records) => { if (active) setStoredTeams(records.flat()); })
      .catch((error: unknown) => { if (active) { setStoredTeams([]); setTeamsError(error instanceof Error ? error.message : 'Unable to load teams.'); } })
      .finally(() => { if (active) setTeamsLoading(false); });
    return () => { active = false; };
  }, [tournaments]);

  useEffect(() => {
    if (status === 'loading' || (status === 'authenticated' && profileState === 'loading')) return;
    const reloadCourtsAndTeams = () => {
      if (!tournaments.length) return;
      void Promise.all(tournaments.map(({ id }) => getCourtsByTournament(id)))
        .then((records) => { setStoredCourts(records.flat()); setCourtsError(null); })
        .catch((error: unknown) => {
          setStoredCourts([]);
          setCourtsError(error instanceof Error ? error.message : 'Unable to load courts.');
        });
      void Promise.all(tournaments.map(({ id }) => getTeamsByTournament(id)))
        .then((records) => { setStoredTeams(records.flat()); setTeamsError(null); })
        .catch((error: unknown) => { setStoredTeams([]); setTeamsError(error instanceof Error ? error.message : 'Unable to load teams.'); });
    };
    const channel = supabase
      .channel('nvsport-court-records')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courts' }, reloadCourtsAndTeams)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'teams' }, reloadCourtsAndTeams)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_players' }, reloadCourtsAndTeams)
      .subscribe((channelStatus) => { if (channelStatus === 'SUBSCRIBED') reloadCourtsAndTeams(); });
    return () => { void supabase.removeChannel(channel); };
  }, [status, profileState, user?.id, tournaments]);

  useEffect(() => {
    playerAccessKeyRef.current = playerAccessKey;
  }, [playerAccessKey]);

  useEffect(() => {
    userAccessKeyRef.current = userAccessKey;
  }, [userAccessKey]);

  const refreshTournaments = useCallback(async () => {
    const requestId = ++tournamentRequestRef.current;
    const accessKey = tournamentAccessKey;
    setTournamentsRequestLoading(true);
    setTournamentsError(null);

    try {
      const records = await getTournaments();
      if (requestId === tournamentRequestRef.current) {
        setStoredTournaments(records);
        setTournamentDataKey(accessKey);
      }
    } catch (error) {
      if (requestId === tournamentRequestRef.current) {
        setTournamentsError(
          error instanceof Error ? error.message : 'Unable to load tournaments.'
        );
      }
    } finally {
      if (requestId === tournamentRequestRef.current) {
        setTournamentsRequestLoading(false);
      }
    }
  }, [tournamentAccessKey]);

  useEffect(() => {
    if (status === 'loading' || (status === 'authenticated' && profileState === 'loading')) {
      return;
    }
    const requestId = ++tournamentRequestRef.current;
    const accessKey = tournamentAccessKey;
    getTournaments()
      .then((records) => {
        if (requestId === tournamentRequestRef.current) {
          setStoredTournaments(records);
          setTournamentDataKey(accessKey);
          setTournamentsError(null);
        }
      })
      .catch((error: unknown) => {
        if (requestId === tournamentRequestRef.current) {
          setStoredTournaments([]);
          setTournamentDataKey(accessKey);
          setTournamentsError(
            error instanceof Error ? error.message : 'Unable to load tournaments.'
          );
        }
      })
      .finally(() => {
        if (requestId === tournamentRequestRef.current) {
          setTournamentsRequestLoading(false);
        }
      });

    return () => {
      if (requestId === tournamentRequestRef.current) {
        tournamentRequestRef.current += 1;
      }
    };
  }, [status, user?.id, profileState, tournamentAccessKey]);

  useEffect(() => {
    if (status === 'loading' || (status === 'authenticated' && profileState === 'loading')) return;
    const channel = supabase.channel('nvsport-tournaments')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, () => void refreshTournaments())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_categories' }, () => void refreshTournaments())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_registrations' }, () => void refreshTournaments())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_players' }, () => void refreshTournaments())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => void refreshTournaments())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courts' }, () => void refreshTournaments())
      .subscribe((channelStatus) => { if (channelStatus === 'SUBSCRIBED') void refreshTournaments(); });
    return () => { void supabase.removeChannel(channel); };
  }, [status, profileState, user?.id, refreshTournaments]);

  useEffect(
    () => () => {
      tournamentRequestRef.current += 1;
    },
    []
  );

  useEffect(() => {
    if (!userAccessKey) {
      userRequestRef.current += 1;
      return;
    }

    const requestId = ++userRequestRef.current;
    const accessKey = userAccessKey;
    getUsers()
      .then((records) => {
        if (
          requestId === userRequestRef.current &&
          userAccessKeyRef.current === accessKey
        ) {
          setUsersSnapshot({ accessKey, records });
          setUserError(null);
          setUserRequestLoadingKey((current) =>
            current === accessKey ? null : current
          );
        }
      })
      .catch((error: unknown) => {
        if (
          requestId === userRequestRef.current &&
          userAccessKeyRef.current === accessKey
        ) {
          setUsersSnapshot((previous) =>
            previous.accessKey === accessKey
              ? previous
              : { accessKey, records: [] }
          );
          setUserError({
            accessKey,
            message: error instanceof Error ? error.message : 'Unable to load users.',
          });
          setUserRequestLoadingKey((current) =>
            current === accessKey ? null : current
          );
        }
      });

    return () => {
      if (requestId === userRequestRef.current) {
        userRequestRef.current += 1;
      }
    };
  }, [userAccessKey]);

  const addTournament = useCallback(
    async (data: TournamentCreateInput) => {
      const created = await createTournamentRecord(data);
      setStoredTournaments((previous) => [
        created,
        ...previous.filter((tournament) => tournament.id !== created.id),
      ]);
      setTournamentDataKey(tournamentAccessKey);
      await refreshTournaments();
      return created;
    },
    [refreshTournaments, tournamentAccessKey]
  );

  const updateTournament = useCallback(
    async (id: string, updates: TournamentUpdateInput) => {
      const updated = await updateTournamentRecord(id, updates);
      setStoredTournaments((previous) =>
        previous.map((tournament) => (tournament.id === id ? updated : tournament))
      );
      setTournamentDataKey(tournamentAccessKey);
      await refreshTournaments();
      return updated;
    },
    [refreshTournaments, tournamentAccessKey]
  );

  const updateTournamentVisibility = useCallback(
    async (id: string, isPublic: boolean) => {
      const updated = await updateTournamentVisibilityRecord(id, isPublic);
      setStoredTournaments((previous) =>
        previous.map((tournament) => (tournament.id === id ? updated : tournament))
      );
      setTournamentDataKey(tournamentAccessKey);
      await refreshTournaments();
      return updated;
    },
    [refreshTournaments, tournamentAccessKey]
  );

  const deleteTournament = useCallback(
    async (id: string) => {
      await deleteTournamentRecord(id);
      setStoredTournaments((previous) =>
        previous.filter((tournament) => tournament.id !== id)
      );
      setTournamentDataKey(tournamentAccessKey);
      await refreshTournaments();
    },
    [refreshTournaments, tournamentAccessKey]
  );

  useEffect(() => {
    if (!playerAccessKey) {
      playerRequestRef.current += 1;
      return;
    }

    const requestId = ++playerRequestRef.current;
    const accessKey = playerAccessKey;
    getPlayers()
      .then((records) => {
        if (
          requestId === playerRequestRef.current &&
          playerAccessKeyRef.current === accessKey
        ) {
          setPlayersSnapshot({ accessKey, records });
          setPlayerError(null);
          setPlayerRequestLoadingKey((current) =>
            current === accessKey ? null : current
          );
        }
      })
      .catch((error: unknown) => {
        if (
          requestId === playerRequestRef.current &&
          playerAccessKeyRef.current === accessKey
        ) {
          setPlayersSnapshot((previous) =>
            previous.accessKey === accessKey
              ? previous
              : { accessKey, records: [] }
          );
          setPlayerError({
            accessKey,
            message: error instanceof Error ? error.message : 'Unable to load players.',
          });
          setPlayerRequestLoadingKey((current) =>
            current === accessKey ? null : current
          );
        }
      });

    return () => {
      if (requestId === playerRequestRef.current) {
        playerRequestRef.current += 1;
      }
    };
  }, [playerAccessKey]);

  const refreshPlayers = useCallback(async () => {
    if (!playerAccessKey) {
      throw new Error('Sign in with an authorized account to load players.');
    }

    const requestId = ++playerRequestRef.current;
    const accessKey = playerAccessKey;
    setPlayerRequestLoadingKey(accessKey);
    setPlayerError(null);

    try {
      const records = await getPlayers();
      if (
        requestId === playerRequestRef.current &&
        playerAccessKeyRef.current === accessKey
      ) {
        setPlayersSnapshot({ accessKey, records });
      }
    } catch (error) {
      if (
        requestId === playerRequestRef.current &&
        playerAccessKeyRef.current === accessKey
      ) {
        setPlayersSnapshot((previous) =>
          previous.accessKey === accessKey
            ? previous
            : { accessKey, records: [] }
        );
        setPlayerError({
          accessKey,
          message: error instanceof Error ? error.message : 'Unable to load players.',
        });
      }
    } finally {
      if (requestId === playerRequestRef.current) {
        setPlayerRequestLoadingKey(null);
      }
    }
  }, [playerAccessKey]);

  const refreshUsers = useCallback(async () => {
    if (!userAccessKey) {
      throw new Error('Sign in with an authorized account to load users.');
    }

    const requestId = ++userRequestRef.current;
    const accessKey = userAccessKey;
    setUserRequestLoadingKey(accessKey);
    setUserError(null);

    try {
      const records = await getUsers();
      if (
        requestId === userRequestRef.current &&
        userAccessKeyRef.current === accessKey
      ) {
        setUsersSnapshot({ accessKey, records });
      }
    } catch (error) {
      if (
        requestId === userRequestRef.current &&
        userAccessKeyRef.current === accessKey
      ) {
        setUsersSnapshot((previous) =>
          previous.accessKey === accessKey
            ? previous
            : { accessKey, records: [] }
        );
        setUserError({
          accessKey,
          message: error instanceof Error ? error.message : 'Unable to load users.',
        });
      }
    } finally {
      if (requestId === userRequestRef.current) {
        setUserRequestLoadingKey(null);
      }
    }
  }, [userAccessKey]);

  useEffect(() => {
    if (!userAccessKey) return;
    const channel = supabase.channel('nvsport-managed-users')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => void refreshUsers())
      .subscribe((channelStatus) => { if (channelStatus === 'SUBSCRIBED') void refreshUsers(); });
    return () => { void supabase.removeChannel(channel); };
  }, [userAccessKey, refreshUsers]);

  const addPlayer = useCallback(
    async (data: PlayerCreateInput) => {
      const created = await createPlayerRecord(data);
      const accessKey = playerAccessKey;
      if (accessKey && playerAccessKeyRef.current === accessKey) {
        setPlayersSnapshot((previous) => ({
          accessKey,
          records: sortPlayerRecords([
            ...previous.records.filter((player) => player.id !== created.id),
            created,
          ]),
        }));
        setPlayerError(null);
      }
      return created;
    },
    [playerAccessKey]
  );

  const updatePlayer = useCallback(
    async (id: string, updates: PlayerUpdateInput) => {
      const updated = await updatePlayerRecord(id, updates);
      const accessKey = playerAccessKey;
      if (accessKey && playerAccessKeyRef.current === accessKey) {
        setPlayersSnapshot((previous) => ({
          accessKey,
          records: sortPlayerRecords(
            previous.records.map((player) =>
              player.id === id ? updated : player
            )
          ),
        }));
        setPlayerError(null);
      }
      return updated;
    },
    [playerAccessKey]
  );

  const deletePlayer = useCallback(
    async (id: string) => {
      await deletePlayerRecord(id);
      const accessKey = playerAccessKey;
      if (accessKey && playerAccessKeyRef.current === accessKey) {
        setPlayersSnapshot((previous) => ({
          accessKey,
          records: previous.records.filter((player) => player.id !== id),
        }));
        setPlayerError(null);
      }
    },
    [playerAccessKey]
  );

  useEffect(() => {
    if (!playerAccessKey) return;
    const channel = supabase.channel('nvsport-players')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, () => void refreshPlayers())
      .subscribe((channelStatus) => { if (channelStatus === 'SUBSCRIBED') void refreshPlayers(); });
    return () => { void supabase.removeChannel(channel); };
  }, [playerAccessKey, refreshPlayers]);

  // Match operations
  const scheduleMatch = useCallback(async (data: ScheduleMatchInput) => {
    await createMatchRecord(data);
    await refreshMatches();
  }, [refreshMatches]);

  const updateMatch = useCallback(async (id: string, updates: Partial<Match>) => {
    await updateMatchRecord(id, updates);
    await refreshMatches();
  }, [refreshMatches]);

  const assignScorer = useCallback(async (matchId: string, scorerId: string, scorerName: string) => {
    await assignMatchScorerRecord(matchId, scorerId, scorerName);
    await refreshMatches();
  }, [refreshMatches]);

  const updateMatchAssignments = useCallback(async (matchId: string, input: { courtId: string | null; scorerId: string | null; scorerName: string | null; status: MatchStatus }) => {
    await updateMatchAssignmentsRecord(matchId, input);
    await refreshMatches();
  }, [refreshMatches]);

  const updateMatchStatus = useCallback(async (matchId: string, status: MatchStatus) => {
    await updateMatchRecord(matchId, { status });
    await refreshMatches();
  }, [refreshMatches]);

  return (
    <TournamentContext.Provider
      value={{
        tournaments,
        tournamentsLoading,
        tournamentsError,
        refreshTournaments,
        addTournament,
        updateTournament,
        updateTournamentVisibility,
        deleteTournament,
        players,
        playersLoading,
        playersError,
        refreshPlayers,
        addPlayer,
        updatePlayer,
        deletePlayer,
        users,
        usersLoading,
        usersError,
        refreshUsers,
        courts,
        courtsLoading: courtsLoadingState,
        courtsError,
        teams,
        teamsLoading: teamsLoadingState,
        teamsError,
        matches,
        matchesLoading,
        matchesError,
        refreshMatches,
        scheduleMatch,
        updateMatch,
        assignScorer,
        updateMatchAssignments,
        updateMatchStatus,
      }}
    >
      {children}
    </TournamentContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTournament = (): TournamentContextType => {
  const context = useContext(TournamentContext);
  if (!context) {
    throw new Error('useTournament must be used within a TournamentProvider');
  }
  return context;
};

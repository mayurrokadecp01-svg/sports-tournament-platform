import React, { createContext, useContext, useState } from 'react';
import { Tournament } from '../types/tournament';
import { Player, Team } from '../types/player';
import { Court, Match, MatchStatus } from '../types/match';
import { UserProfile, UserRole } from '../types/user';
import {
  INITIAL_TOURNAMENTS,
  INITIAL_PLAYERS,
  INITIAL_TEAMS,
  INITIAL_COURTS,
  INITIAL_MATCHES,
  INITIAL_USERS,
} from '../data/mockData';

interface TournamentContextType {
  // Tournaments
  tournaments: Tournament[];
  addTournament: (tournament: Omit<Tournament, 'id' | 'created_at' | 'updated_at'>) => Tournament;
  updateTournament: (id: string, updates: Partial<Tournament>) => void;
  deleteTournament: (id: string) => void;

  // Players
  players: Player[];
  addPlayer: (player: Omit<Player, 'id' | 'created_at' | 'updated_at'>) => Player;
  updatePlayer: (id: string, updates: Partial<Player>) => void;
  deletePlayer: (id: string) => void;

  // Teams
  teams: Team[];
  addTeam: (team: Omit<Team, 'id' | 'created_at' | 'updated_at'>) => Team;

  // Courts
  courts: Court[];
  addCourt: (court: Omit<Court, 'id' | 'created_at' | 'updated_at'>) => Court;
  toggleCourtAvailability: (id: string) => void;

  // Matches
  matches: Match[];
  scheduleMatch: (match: Omit<Match, 'id' | 'created_at' | 'updated_at'>) => Match;
  updateMatch: (id: string, updates: Partial<Match>) => void;
  assignScorer: (matchId: string, scorerId: string, scorerName: string) => void;
  updateMatchStatus: (matchId: string, status: MatchStatus) => void;

  // Users
  users: UserProfile[];
  inviteUser: (user: Omit<UserProfile, 'id' | 'created_at' | 'updated_at'>) => UserProfile;
  updateUserRole: (id: string, role: UserRole) => void;
}

const TournamentContext = createContext<TournamentContextType | undefined>(undefined);

export const TournamentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tournaments, setTournaments] = useState<Tournament[]>(INITIAL_TOURNAMENTS);
  const [players, setPlayers] = useState<Player[]>(INITIAL_PLAYERS);
  const [teams, setTeams] = useState<Team[]>(INITIAL_TEAMS);
  const [courts, setCourts] = useState<Court[]>(INITIAL_COURTS);
  const [matches, setMatches] = useState<Match[]>(INITIAL_MATCHES);
  const [users, setUsers] = useState<UserProfile[]>(INITIAL_USERS);

  // Tournament operations
  const addTournament = (data: Omit<Tournament, 'id' | 'created_at' | 'updated_at'>) => {
    const newTournament: Tournament = {
      ...data,
      id: `tourney-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setTournaments((prev) => [newTournament, ...prev]);
    return newTournament;
  };

  const updateTournament = (id: string, updates: Partial<Tournament>) => {
    setTournaments((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates, updated_at: new Date().toISOString() } : t))
    );
  };

  const deleteTournament = (id: string) => {
    setTournaments((prev) => prev.filter((t) => t.id !== id));
  };

  // Player operations
  const addPlayer = (data: Omit<Player, 'id' | 'created_at' | 'updated_at'>) => {
    const newPlayer: Player = {
      ...data,
      id: `player-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setPlayers((prev) => [newPlayer, ...prev]);
    return newPlayer;
  };

  const updatePlayer = (id: string, updates: Partial<Player>) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates, updated_at: new Date().toISOString() } : p))
    );
  };

  const deletePlayer = (id: string) => {
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  };

  // Team operations
  const addTeam = (data: Omit<Team, 'id' | 'created_at' | 'updated_at'>) => {
    const newTeam: Team = {
      ...data,
      id: `team-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setTeams((prev) => [newTeam, ...prev]);
    return newTeam;
  };

  // Court operations
  const addCourt = (data: Omit<Court, 'id' | 'created_at' | 'updated_at'>) => {
    const newCourt: Court = {
      ...data,
      id: `court-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setCourts((prev) => [...prev, newCourt]);
    return newCourt;
  };

  const toggleCourtAvailability = (id: string) => {
    setCourts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, is_available: !c.is_available, updated_at: new Date().toISOString() } : c))
    );
  };

  // Match operations
  const scheduleMatch = (data: Omit<Match, 'id' | 'created_at' | 'updated_at'>) => {
    const newMatch: Match = {
      ...data,
      id: `match-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setMatches((prev) => [newMatch, ...prev]);
    return newMatch;
  };

  const updateMatch = (id: string, updates: Partial<Match>) => {
    setMatches((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...updates, updated_at: new Date().toISOString() } : m))
    );
  };

  const assignScorer = (matchId: string, scorerId: string, scorerName: string) => {
    setMatches((prev) =>
      prev.map((m) =>
        m.id === matchId
          ? { ...m, scorer_id: scorerId, scorer_name: scorerName, updated_at: new Date().toISOString() }
          : m
      )
    );
  };

  const updateMatchStatus = (matchId: string, status: MatchStatus) => {
    setMatches((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, status, updated_at: new Date().toISOString() } : m))
    );
  };

  // User operations
  const inviteUser = (data: Omit<UserProfile, 'id' | 'created_at' | 'updated_at'>) => {
    const newUser: UserProfile = {
      ...data,
      id: `user-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setUsers((prev) => [...prev, newUser]);
    return newUser;
  };

  const updateUserRole = (id: string, role: UserRole) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, role, updated_at: new Date().toISOString() } : u))
    );
  };

  return (
    <TournamentContext.Provider
      value={{
        tournaments,
        addTournament,
        updateTournament,
        deleteTournament,
        players,
        addPlayer,
        updatePlayer,
        deletePlayer,
        teams,
        addTeam,
        courts,
        addCourt,
        toggleCourtAvailability,
        matches,
        scheduleMatch,
        updateMatch,
        assignScorer,
        updateMatchStatus,
        users,
        inviteUser,
        updateUserRole,
      }}
    >
      {children}
    </TournamentContext.Provider>
  );
};

export const useTournament = (): TournamentContextType => {
  const context = useContext(TournamentContext);
  if (!context) {
    throw new Error('useTournament must be used within a TournamentProvider');
  }
  return context;
};

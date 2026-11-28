import React from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Radio,
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { SPORTS_LIST } from '../../config/sports';
import { useTournament } from '../../context/TournamentContext';

export const HomePage: React.FC = () => {
  const { matches, tournaments, matchesLoading, matchesError, refreshMatches } = useTournament();

  const liveMatches = matches.filter((m) => m.status === 'live');
  const activeTournaments = tournaments.filter((t) => t.status === 'ongoing' || t.status === 'upcoming');

  return (
    <div className="space-y-16 pb-16">
      {matchesError && <div role="alert" className="mx-auto mt-4 max-w-7xl rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{matchesError} <button className="ml-2 underline" onClick={() => void refreshMatches()}>Retry</button></div>}
      {matchesLoading && <p role="status" className="sr-only">Loading live match data…</p>}
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-950 text-white py-16 sm:py-24 border-b border-slate-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(37,99,235,0.28),rgba(255,255,255,0))]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-bold text-blue-400">
                <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                OFFICIAL BWF SCORING & TOURNAMENT ENGINE
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.1]">
                Professional Sports Tournament &{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-sky-300 to-lime-300">
                  Live Scoring
                </span>{' '}
                Platform
              </h1>

              <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                Seamlessly manage badminton championships, real-time court allocations,
                player rosters, and live point-by-point public scoreboards with instant commentary.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3.5 pt-2">
                <Link to="/live">
                  <Button
                    size="lg"
                    className="bg-red-600 hover:bg-red-500 text-white font-bold shadow-lg shadow-red-600/30"
                  >
                    <Radio className="h-4 w-4 mr-1.5 animate-pulse" />
                    Watch Live Matches ({liveMatches.length})
                  </Button>
                </Link>
                <Link to="/tournaments">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-slate-700 bg-slate-900/80 text-white hover:bg-slate-800 hover:border-slate-600 font-bold"
                  >
                    Explore Tournaments
                  </Button>
                </Link>
                <Link to="/admin">
                  <Button
                    size="lg"
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold"
                  >
                    Organizer Console
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </Button>
                </Link>
              </div>

              <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-6 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>21-Point BWF Rules Engine</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>Realtime Spectator Sync</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>PostgreSQL Audit Trail</span>
                </div>
              </div>
            </div>

            {/* Hero Live Match Card Teaser */}
            <div className="lg:col-span-5">
              {liveMatches.length > 0 ? (
                <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-sm">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <Badge variant="live" className="text-[10px] px-2 py-0.5">
                        LIVE NOW
                      </Badge>
                      <span className="text-xs font-bold text-slate-300">
                        {liveMatches[0].court_name || 'Unassigned court'} • {liveMatches[0].round_name}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 font-mono">
                      Game {liveMatches[0].current_game} of 3
                    </span>
                  </div>

                  <div className="py-6 space-y-4">
                    {/* Side A */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white text-sm">
                          {liveMatches[0].side_a.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-base">
                              {liveMatches[0].side_a.name}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400">
                            {liveMatches[0].side_a.country || '—'} {liveMatches[0].side_a.seed && `• Seed ${liveMatches[0].side_a.seed}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-xs text-slate-400 font-mono space-x-1">
                          {liveMatches[0].games.slice(0, liveMatches[0].current_game - 1).map((g, idx) => (
                            <span key={idx}>({g.sideAScore})</span>
                          ))}
                        </div>
                        <span className="text-4xl font-black text-lime-400 font-mono">
                          {liveMatches[0].games[liveMatches[0].current_game - 1]?.sideAScore ?? 0}
                        </span>
                      </div>
                    </div>

                    {/* Side B */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-slate-800 flex items-center justify-center font-bold text-slate-300 text-sm">
                          {liveMatches[0].side_b.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <span className="font-bold text-white text-base">
                            {liveMatches[0].side_b.name}
                          </span>
                          <div className="text-xs text-slate-400">
                            {liveMatches[0].side_b.country || '—'} {liveMatches[0].side_b.seed && `• Seed ${liveMatches[0].side_b.seed}`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-xs text-slate-400 font-mono space-x-1">
                          {liveMatches[0].games.slice(0, liveMatches[0].current_game - 1).map((g, idx) => (
                            <span key={idx}>({g.sideBScore})</span>
                          ))}
                        </div>
                        <span className="text-4xl font-black text-slate-300 font-mono">
                          {liveMatches[0].games[liveMatches[0].current_game - 1]?.sideBScore ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-800 pt-3.5 flex items-center justify-between text-xs text-slate-400">
                    <span className="truncate max-w-[220px]">
                      Live score and match details
                    </span>
                    <Link
                      to={`/live/${liveMatches[0].id}`}
                      className="text-blue-400 hover:text-blue-300 font-bold inline-flex items-center gap-1"
                    >
                      Open Live Board <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Featured Live Matches Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <Badge variant="live" className="mb-2 text-xs">
              LIVE ARENA
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Ongoing Live Matches
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Point-by-point court updates with zero refresh required.
            </p>
          </div>
          <Link to="/live">
            <Button variant="outline" size="sm" className="font-semibold text-xs border-slate-300">
              View All Live Courts ({liveMatches.length})
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {liveMatches.map((m) => (
            <Card key={m.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow bg-white overflow-hidden">
              <div className="bg-slate-900 px-5 py-2.5 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="live" className="text-[10px]">
                    LIVE
                  </Badge>
                  <span className="text-xs font-bold text-slate-300">
                    {m.court_name} • {m.category.replace('_', ' ').toUpperCase()}
                  </span>
                </div>
                <span className="text-xs font-mono text-lime-400 font-bold">
                  Game {m.current_game} of 3
                </span>
              </div>
              <CardContent className="p-5 space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-slate-900 text-base">{m.side_a.name}</span>
                      <span className="text-xs text-slate-400">({m.side_a.country || '—'})</span>
                    </div>
                    <span className="text-2xl font-black font-mono text-slate-900">
                      {m.games[m.current_game - 1]?.sideAScore ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2 w-2 rounded-full bg-transparent" />
                      <span className="font-bold text-slate-900 text-base">{m.side_b.name}</span>
                      <span className="text-xs text-slate-400">({m.side_b.country || '—'})</span>
                    </div>
                    <span className="text-2xl font-black font-mono text-slate-900">
                      {m.games[m.current_game - 1]?.sideBScore ?? 0}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500">{m.round_name}</span>
                  <Link to={`/live/${m.id}`}>
                    <Button size="sm" className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs h-8">
                      Spectator Board <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Upcoming & Active Tournaments Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <Badge variant="secondary" className="mb-2">
              TOURNAMENT CIRCUIT
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Featured Tournaments
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              National championships, state circuits, and regional open brackets.
            </p>
          </div>
          <Link to="/tournaments">
            <Button variant="outline" size="sm" className="font-semibold text-xs border-slate-300">
              Browse All Tournaments
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {activeTournaments.map((t) => (
            <Card key={t.id} className="border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <Badge variant={t.status === 'ongoing' ? 'success' : 'secondary'} className="font-bold">
                    {t.status.toUpperCase()}
                  </Badge>
                  <span className="text-xs text-slate-500 font-semibold">{t.total_courts} Courts</span>
                </div>
                <CardTitle className="text-lg font-bold text-slate-900 mt-2">
                  {t.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {t.description}
                </p>
                <div className="space-y-1.5 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span>{t.start_date} to {t.end_date}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{t.venue}, {t.city}</span>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">{t.categories.length} Categories</span>
                  <Link to={`/tournaments/${t.id}`}>
                    <Button variant="outline" size="sm" className="text-xs font-bold">
                      View Details
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Sports Categories Directory Grid */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <Badge variant="outline" className="mb-2">
              SPORTS DIRECTORY
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Disciplines & Roadmap
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Badminton is fully active. Cricket, Football, Basketball, and Tennis are in active development.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {SPORTS_LIST.map((sport) => {
            const isActive = sport.status === 'active';
            return (
              <Card
                key={sport.id}
                className={`transition-all duration-200 hover:shadow-md ${
                  isActive ? 'border-blue-200 ring-1 ring-blue-500/20 bg-white' : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center ${
                        isActive ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {isActive ? <Activity className="h-5 w-5" /> : <Trophy className="h-5 w-5" />}
                    </div>
                    <Badge variant={isActive ? 'success' : 'outline'} className="font-bold text-xs">
                      {isActive ? '● ACTIVE' : 'COMING SOON'}
                    </Badge>
                  </div>
                  <CardTitle className="mt-3 text-lg font-bold text-slate-900">
                    {sport.name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {sport.description}
                  </p>
                  <Link
                    to={`/sports/${sport.id}`}
                    className="inline-flex items-center text-xs font-bold text-blue-600 hover:text-blue-700 pt-1"
                  >
                    {isActive ? 'Explore Badminton Engine →' : 'View Coming Soon Page →'}
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
};

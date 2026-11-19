import React from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Users,
  Calendar,
  Radio,
  Layers,
  ArrowRight,
  TrendingUp,
  Activity,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';

export const AdminDashboardPage: React.FC = () => {
  const { tournaments, players, matches, courts, users } = useTournament();

  const liveMatches = matches.filter((m) => m.status === 'live');
  const scheduledMatches = matches.filter((m) => m.status === 'scheduled');
  const availableCourts = courts.filter((c) => c.is_available);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Tournament Operations Center"
        description="High-level dashboard monitoring live court scoring, player rosters, tournament draws, and official umpire consoles."
        actions={
          <div className="flex items-center gap-2.5">
            <Link to="/admin/tournaments">
              <Button className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
                <Plus className="h-3.5 w-3.5 mr-1" /> New Tournament
              </Button>
            </Link>
            <Link to="/admin/scoring">
              <Button className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs">
                <Radio className="h-3.5 w-3.5 mr-1 animate-pulse" /> Launch Umpire Desk
              </Button>
            </Link>
          </div>
        }
      />

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Tournaments
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{tournaments.length}</h3>
              <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                <TrendingUp className="h-3 w-3" /> {tournaments.filter((t) => t.status === 'ongoing').length} Ongoing
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Trophy className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Live Matches
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{liveMatches.length}</h3>
              <span className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-0.5">
                <Radio className="h-3 w-3 animate-pulse" /> Realtime Scored
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <Activity className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Courts Active
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{availableCourts.length} / {courts.length}</h3>
              <span className="text-xs text-slate-500 font-medium mt-0.5">
                Station Availability
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Registered Players
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{players.length}</h3>
              <span className="text-xs text-blue-600 font-semibold mt-0.5">
                Singles & Doubles Pairs
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Two Column Layout: Live Court Quick View & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Courts Live Monitor */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Radio className="h-4 w-4 text-red-500 animate-pulse" />
              Live Scoring Court Status
            </h3>
            <Link to="/admin/scoring" className="text-xs font-bold text-blue-600 hover:text-blue-700">
              Open Scorer Hub →
            </Link>
          </div>

          <div className="space-y-3">
            {liveMatches.map((m) => (
              <Card key={m.id} className="border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Badge variant="live" className="text-[10px]">
                      COURT {m.court_id?.replace('court-', '')}
                    </Badge>
                    <span className="text-xs font-bold text-slate-700">{m.category.replace('_', ' ').toUpperCase()}</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-600">
                    Game {m.current_game} of 3
                  </span>
                </div>

                <div className="py-3 flex items-center justify-between">
                  <div className="space-y-1 text-sm font-bold text-slate-900">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-lime-500" />
                      <span>{m.side_a.name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <span className="h-2 w-2 rounded-full bg-transparent" />
                      <span>{m.side_b.name}</span>
                    </div>
                  </div>

                  <div className="text-right space-y-1 font-mono font-black text-xl text-slate-900">
                    <div>{m.games[m.current_game - 1]?.sideAScore ?? 0}</div>
                    <div className="text-slate-600">{m.games[m.current_game - 1]?.sideBScore ?? 0}</div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Umpire: {m.scorer_name}</span>
                  <Link to={`/admin/scoring/${m.id}`}>
                    <Button size="sm" className="bg-slate-900 hover:bg-slate-800 text-xs h-7 font-bold">
                      Control Scoring Desk
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Quick Operations & Activity Feed */}
        <div className="lg:col-span-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Platform Activity Stream</h3>
          <Card className="border-slate-200 bg-white p-5 space-y-4">
            <div className="space-y-3.5 text-xs">
              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-800">Point Awarded: Axelsen (19 - 18)</p>
                  <p className="text-slate-500 text-[11px]">Court 1 • Match 63 (Final) • 1 min ago</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-800">Match Scheduled on Court 3</p>
                  <p className="text-slate-500 text-[11px]">Lakshya Sen vs Kidambi Srikanth • 15 mins ago</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 mt-0.5">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-800">New Player Verified</p>
                  <p className="text-slate-500 text-[11px]">Viktor Axelsen (BWF-25831) registered • 1 hour ago</p>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-400">PostgreSQL Audit Logging Active</span>
              <span className="text-emerald-600 font-bold">100% In Sync</span>
            </div>
          </Card>

          {/* Quick Nav Cards */}
          <div className="grid grid-cols-2 gap-3">
            <Link to="/admin/courts">
              <Card className="p-3.5 border-slate-200 hover:border-blue-400 transition-colors bg-white">
                <span className="text-xs font-bold text-slate-900 block">Manage Courts</span>
                <span className="text-[11px] text-slate-500">Toggle availability & stations</span>
              </Card>
            </Link>
            <Link to="/admin/players">
              <Card className="p-3.5 border-slate-200 hover:border-blue-400 transition-colors bg-white">
                <span className="text-xs font-bold text-slate-900 block">Player Roster</span>
                <span className="text-[11px] text-slate-500">Seeds & categories</span>
              </Card>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

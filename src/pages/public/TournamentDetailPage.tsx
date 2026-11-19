import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Trophy,
  Calendar,
  MapPin,
  Users,
  ArrowLeft,
  Radio,
  Layers,
  ArrowRight,
  Shield,
  Medal,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';

export const TournamentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { tournaments, matches, courts } = useTournament();
  const [activeTab, setActiveTab] = useState('overview');

  const tournament = tournaments.find((t) => t.id === id || t.slug === id) || tournaments[0];
  const tournamentMatches = matches.filter((m) => m.tournament_id === tournament.id);
  const liveMatches = tournamentMatches.filter((m) => m.status === 'live');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <Link
          to="/tournaments"
          className="inline-flex items-center text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Tournaments
        </Link>
      </div>

      <PageHeader
        title={tournament.name}
        description={tournament.description}
        badge={
          <Badge
            variant={tournament.status === 'ongoing' ? 'success' : 'secondary'}
            className="font-bold text-xs"
          >
            {tournament.status.toUpperCase()}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-3">
            <Link to="/live">
              <Button className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs">
                <Radio className="h-3.5 w-3.5 mr-1.5 animate-pulse" />
                Live Court Scoreboards ({liveMatches.length})
              </Button>
            </Link>
          </div>
        }
      />

      {/* Highlights Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border-slate-200">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Venue & City</span>
          <p className="mt-1 text-sm font-bold text-slate-900">{tournament.venue}</p>
          <span className="text-xs text-slate-500">{tournament.city}, {tournament.country}</span>
        </Card>
        <Card className="p-4 border-slate-200">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Competition Dates</span>
          <p className="mt-1 text-sm font-bold text-slate-900">{tournament.start_date} to {tournament.end_date}</p>
          <span className="text-xs text-slate-500">Official BWF Calendar</span>
        </Card>
        <Card className="p-4 border-slate-200">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Format & Rules</span>
          <p className="mt-1 text-sm font-bold text-slate-900">Single Elimination</p>
          <span className="text-xs text-slate-500">Best of 3 Games (21 pts, 30 cap)</span>
        </Card>
        <Card className="p-4 border-slate-200">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Active Courts</span>
          <p className="mt-1 text-sm font-bold text-slate-900">{tournament.total_courts} Courts</p>
          <span className="text-xs text-emerald-600 font-semibold">{liveMatches.length} Matches Live</span>
        </Card>
      </div>

      {/* Tabs Section */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview & Categories</TabsTrigger>
          <TabsTrigger value="matches">Tournament Matches ({tournamentMatches.length})</TabsTrigger>
          <TabsTrigger value="courts">Courts & Venues ({courts.length})</TabsTrigger>
        </TabsList>

        {/* Tab 1: Categories */}
        <TabsContent value="overview" className="space-y-6 mt-6">
          <h3 className="text-lg font-bold text-slate-900">Tournament Divisions & Categories</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {tournament.categories.map((cat) => (
              <Card key={cat.id} className="border-slate-200 p-5 space-y-3 bg-white">
                <div className="flex items-center justify-between">
                  <Badge variant="secondary" className="font-bold text-[10px]">
                    {cat.category.replace('_', ' ').toUpperCase()}
                  </Badge>
                  <span className="text-xs text-emerald-600 font-bold">{cat.prize_pool || '$5,000'}</span>
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-base">{cat.name}</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Bracket size: Max {cat.max_participants} players
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Entry Fee: ${cat.entry_fee || 50}</span>
                  <span className="text-blue-600 font-semibold">Draws Open</span>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 2: Matches */}
        <TabsContent value="matches" className="space-y-4 mt-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">Fixtures & Schedule</h3>
          </div>
          <div className="space-y-3">
            {tournamentMatches.map((m) => (
              <Card key={m.id} className="border-slate-200 p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={m.status === 'live' ? 'live' : m.status === 'completed' ? 'default' : 'outline'} className="text-[10px]">
                      {m.status.toUpperCase()}
                    </Badge>
                    <span className="text-xs font-bold text-slate-500">{m.court_name} • {m.round_name}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>{m.side_a.name}</span>
                    <span className="text-xs text-slate-400 font-normal">vs</span>
                    <span>{m.side_b.name}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {m.status === 'live' ? (
                    <Link to={`/live/${m.id}`}>
                      <Button size="sm" className="bg-red-600 hover:bg-red-500 font-bold text-xs h-8">
                        <Radio className="h-3 w-3 mr-1 animate-pulse" /> Live Board
                      </Button>
                    </Link>
                  ) : m.status === 'completed' ? (
                    <Link to={`/live/${m.id}`}>
                      <Button variant="outline" size="sm" className="text-xs h-8">
                        View Result
                      </Button>
                    </Link>
                  ) : (
                    <span className="text-xs text-slate-500 font-semibold">Scheduled: {new Date(m.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: Courts */}
        <TabsContent value="courts" className="space-y-4 mt-6">
          <h3 className="text-lg font-bold text-slate-900">Venue Station Allocation</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {courts.map((court) => (
              <Card key={court.id} className="border-slate-200 p-5 space-y-3 bg-white">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-sm">{court.name}</span>
                  <Badge variant={court.is_available ? 'success' : 'outline'} className="text-[10px]">
                    {court.is_available ? 'ACTIVE' : 'INACTIVE'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  {court.court_number <= 2 ? 'Live broadcast station streaming to spectators' : 'Scheduled matches in queue'}
                </p>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Radio,
  Loader2,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '../../components/ui/alert';

export const TournamentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const {
    tournaments,
    tournamentsLoading,
    tournamentsError,
    refreshTournaments,
    matches,
  } = useTournament();
  const [activeTab, setActiveTab] = useState('overview');

  const tournament = tournaments.find(
    (t) => t.is_public === true && (t.id === id || t.slug === id)
  );

  if (tournamentsLoading && !tournament) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading tournament...
        </div>
      </div>
    );
  }

  if (tournamentsError && !tournament) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Alert variant="destructive">
          <AlertTitle>Unable to load tournament</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{tournamentsError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void refreshTournaments()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Link
          to="/tournaments"
          className="inline-flex items-center text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Tournaments
        </Link>
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          <h2 className="text-base font-bold text-slate-800">Tournament not found</h2>
          <p className="mt-1 text-xs">It may be private, unavailable, or no longer exist.</p>
        </div>
      </div>
    );
  }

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
          <p className="mt-1 text-sm font-bold text-slate-900">
            {tournament.format.replace(/_/g, ' ')}
          </p>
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
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="matches">Tournament Matches ({tournamentMatches.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6 mt-6">
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Tournament Categories</h3>
            {tournament.categories.length === 0 ? (
              <p className="text-sm text-slate-500">No public categories are available yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {tournament.categories.map((category) => (
                  <Card key={category.id} className="border-slate-200 p-5 space-y-2">
                    <Badge variant="secondary" className="text-[10px] font-bold">
                      {category.category.replace(/_/g, ' ').toUpperCase()}
                    </Badge>
                    <h4 className="font-bold text-slate-900">{category.name}</h4>
                    <p className="text-xs text-slate-600">
                      Capacity: {category.max_participants} participants
                    </p>
                    <p className="text-xs text-slate-600">
                      Status: {category.status.replace(/_/g, ' ')}
                    </p>
                  </Card>
                ))}
              </div>
            )}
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
            {tournamentMatches.length === 0 && (
              <p className="text-sm text-slate-500">No matches are available for this tournament yet.</p>
            )}
          </div>
        </TabsContent>

      </Tabs>
    </div>
  );
};

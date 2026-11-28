import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Calendar,
  MapPin,
  Users,
  ArrowRight,
  Search,
  Loader2,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Alert, AlertDescription, AlertTitle } from '../../components/ui/alert';

export const TournamentsPage: React.FC = () => {
  const {
    tournaments,
    tournamentsLoading,
    tournamentsError,
    refreshTournaments,
  } = useTournament();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  const publicTournaments = useMemo(
    () => tournaments.filter((tournament) => tournament.is_public === true),
    [tournaments]
  );

  const filteredTournaments = useMemo(() => {
    return publicTournaments.filter((t) => {
      const matchesSearch =
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.venue.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = selectedStatus === 'all' || t.status === selectedStatus;
      return matchesSearch && matchesStatus;
    });
  }, [publicTournaments, searchQuery, selectedStatus]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="Tournaments & Championships"
        description="Explore ongoing, upcoming, and completed badminton tournaments. Follow match brackets, court distributions, and live results."
        badge={
          <Badge variant="secondary" className="font-bold">
            {publicTournaments.length} TOURNAMENTS
          </Badge>
        }
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-stretch sm:items-center bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tournament by name, city, or venue..."
            className="pl-9 text-xs"
          />
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { label: 'All', value: 'all' },
            { label: 'Ongoing', value: 'ongoing' },
            { label: 'Upcoming', value: 'upcoming' },
            { label: 'Completed', value: 'completed' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setSelectedStatus(tab.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                selectedStatus === tab.value
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {tournamentsError && (
        <Alert variant="destructive">
          <AlertTitle>Unable to load tournaments</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{tournamentsError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void refreshTournaments()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Tournaments Grid */}
      {tournamentsLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading tournaments...
        </div>
      ) : tournamentsError && tournaments.length === 0 ? null : filteredTournaments.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center text-slate-500">
          <Trophy className="h-10 w-10 text-slate-400 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-800">
            {publicTournaments.length === 0 ? 'No published tournaments are available yet' : 'No tournaments match your search'}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {publicTournaments.length === 0
              ? 'Published tournaments will appear here.'
              : 'Try adjusting your filters or keyword query.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTournaments.map((t) => (
            <Card
              key={t.id}
              className="flex flex-col justify-between border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow"
            >
              <CardHeader className="space-y-3">
                <div className="flex items-center justify-between">
                  <Badge
                    variant={
                      t.status === 'ongoing'
                        ? 'success'
                        : t.status === 'upcoming'
                        ? 'secondary'
                        : 'outline'
                    }
                    className="font-bold text-xs"
                  >
                    {t.status.toUpperCase()}
                  </Badge>
                  <span className="text-xs font-semibold text-slate-500">{t.total_courts} Courts</span>
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-slate-900 line-clamp-1">
                    {t.name}
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {t.description}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-0">
                <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span>{t.start_date} to {t.end_date}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate">{t.venue}, {t.city}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <span>{t.total_players} Registered Participants</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <Link to={`/tournaments/${t.id}`}>
                    <Button size="sm" className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
                      View Bracket <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

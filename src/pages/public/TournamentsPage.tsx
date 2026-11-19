import React from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Calendar, MapPin, Users, ArrowRight, Filter } from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';

export const TournamentsPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="Tournaments"
        description="Browse all ongoing, upcoming, and completed badminton tournaments. Follow brackets, courts, and real-time match results."
        badge={
          <Badge variant="secondary" className="font-bold">
            BADMINTON CHAMPIONSHIPS
          </Badge>
        }
      />

      {/* Featured Tournament Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge variant="success" className="font-bold">
                ONGOING
              </Badge>
              <Badge variant="outline" className="text-slate-600">
                Badminton • 4 Courts Active
              </Badge>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              National Badminton Open Championship 2026
            </h2>
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-500">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-400" />
                <span>Nov 18 - Nov 22, 2026</span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-400" />
                <span>Indira Sports Complex, New Delhi</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Users className="h-4 w-4 text-slate-400" />
                <span>64 Registered Players</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link to="/tournaments/national-open-2026">
              <Button className="bg-blue-600 hover:bg-blue-500 text-white font-bold">
                View Tournament Details
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </Link>
            <Link to="/live">
              <Button variant="outline" className="border-red-200 text-red-600 hover:bg-red-50 font-bold">
                Watch Live Courts
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

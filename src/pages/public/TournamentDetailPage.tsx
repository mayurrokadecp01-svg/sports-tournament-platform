import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { Trophy, Calendar, MapPin, Users, ArrowLeft, Radio, ArrowRight } from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

export const TournamentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <Link
          to="/tournaments"
          className="inline-flex items-center text-sm font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Tournaments
        </Link>
      </div>

      <PageHeader
        title="National Badminton Open Championship 2026"
        description="Premier tier-1 national ranking tournament featuring Men's & Women's Singles, Doubles and Mixed Doubles categories."
        badge={
          <Badge variant="success" className="font-bold">
            ONGOING
          </Badge>
        }
        actions={
          <div className="flex items-center gap-3">
            <Link to="/live">
              <Button className="bg-red-600 hover:bg-red-500 text-white font-bold">
                <Radio className="h-4 w-4 mr-1.5 animate-pulse" />
                Live Court Scoreboards
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="p-5 border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-400">Venue & City</span>
          <p className="mt-1 text-base font-bold text-slate-900">Indira Sports Complex</p>
          <span className="text-xs text-slate-500">New Delhi, India</span>
        </Card>
        <Card className="p-5 border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-400">Dates</span>
          <p className="mt-1 text-base font-bold text-slate-900">Nov 18 - Nov 22, 2026</p>
          <span className="text-xs text-slate-500">5 Competition Days</span>
        </Card>
        <Card className="p-5 border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-400">Format</span>
          <p className="mt-1 text-base font-bold text-slate-900">Single Elimination</p>
          <span className="text-xs text-slate-500">Best of 3 Games (21 pts)</span>
        </Card>
        <Card className="p-5 border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-400">Total Courts</span>
          <p className="mt-1 text-base font-bold text-slate-900">4 Active Courts</p>
          <span className="text-xs text-emerald-600 font-semibold">All courts streaming live</span>
        </Card>
      </div>
    </div>
  );
};

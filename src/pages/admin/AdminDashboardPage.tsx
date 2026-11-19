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
} from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';

export const AdminDashboardPage: React.FC = () => {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Tournament Operations Dashboard"
        description="High-level overview of active tournaments, court allocations, scheduled matches, and real-time scorer consoles."
        actions={
          <div className="flex items-center gap-3">
            <Link to="/admin/tournaments">
              <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
                <Plus className="h-4 w-4 mr-1.5" /> Create Tournament
              </Button>
            </Link>
            <Link to="/admin/scoring">
              <Button className="bg-red-600 hover:bg-red-500 text-white font-bold">
                <Radio className="h-4 w-4 mr-1.5 animate-pulse" /> Launch Live Scorer
              </Button>
            </Link>
          </div>
        }
      />

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="border-slate-200">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active Tournaments
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">1</h3>
              <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                <TrendingUp className="h-3 w-3" /> National Open 2026
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Trophy className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Live Matches
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">2</h3>
              <span className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-0.5">
                <Radio className="h-3 w-3 animate-pulse" /> Courts 1 & 2 Live
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <Activity className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active Courts
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">4</h3>
              <span className="text-xs text-slate-500 font-medium mt-0.5">
                Indira Sports Complex
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Registered Players
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">64</h3>
              <span className="text-xs text-blue-600 font-semibold mt-0.5">
                Singles & Doubles
              </span>
            </div>
            <div className="h-11 w-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Action Navigation Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-slate-200 hover:border-blue-400 transition-colors">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center justify-between">
              <span>Court Management</span>
              <Layers className="h-4 w-4 text-slate-400" />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              Configure court allocations, match queues, court availability, and scheduled rotations.
            </p>
            <Link to="/admin/courts" className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              Manage Courts <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="border-slate-200 hover:border-blue-400 transition-colors">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center justify-between">
              <span>Match Scheduling</span>
              <Calendar className="h-4 w-4 text-slate-400" />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              Set match rounds, assign players, configure tournament categories, and assign scorers.
            </p>
            <Link to="/admin/matches" className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              Match Schedule <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="border-slate-200 hover:border-blue-400 transition-colors">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center justify-between">
              <span>Player & Team Rosters</span>
              <Users className="h-4 w-4 text-slate-400" />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              Manage player profiles, seeded rankings, doubles pairs, and category registrations.
            </p>
            <Link to="/admin/players" className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              Player Registry <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

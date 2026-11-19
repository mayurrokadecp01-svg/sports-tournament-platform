import React from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Activity,
  Trophy,
  Flame,
  Target,
  Zap,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Bell,
  Radio,
  Calendar,
  Layers,
} from 'lucide-react';
import { SPORTS_REGISTRY } from '../../config/sports';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

const iconMap: Record<string, React.ReactNode> = {
  badminton: <Activity className="h-10 w-10 text-lime-400" />,
  cricket: <Flame className="h-10 w-10 text-amber-400" />,
  football: <Trophy className="h-10 w-10 text-emerald-400" />,
  basketball: <Target className="h-10 w-10 text-orange-400" />,
  tennis: <Zap className="h-10 w-10 text-sky-400" />,
};

export const SportDetailPage: React.FC = () => {
  const { sportId } = useParams<{ sportId: string }>();
  const sport = sportId ? SPORTS_REGISTRY[sportId] : undefined;

  if (!sport) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center">
        <h2 className="text-2xl font-bold text-slate-900">Sport Not Found</h2>
        <p className="mt-2 text-sm text-slate-500">
          The requested sport could not be found in our registry.
        </p>
        <Link to="/sports" className="mt-4 inline-block">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Sports Directory
          </Button>
        </Link>
      </div>
    );
  }

  const isActive = sport.status === 'active';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Back button */}
      <div>
        <Link
          to="/sports"
          className="inline-flex items-center text-sm font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Sports Directory
        </Link>
      </div>

      {/* Header Banner */}
      <div className="rounded-3xl bg-slate-900 text-white p-8 sm:p-12 shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 -mt-8 -mr-8 h-64 w-64 rounded-full bg-blue-600/10 blur-3xl" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-800 border border-slate-700">
              {iconMap[sport.id] || <Trophy className="h-10 w-10 text-lime-400" />}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
                  {sport.name}
                </h1>
                {isActive ? (
                  <Badge variant="success" className="font-bold">
                    Active Sport
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-amber-400 border-amber-400/40 bg-amber-400/10">
                    Coming Soon
                  </Badge>
                )}
              </div>
              <p className="mt-2 text-slate-300 max-w-2xl text-base leading-relaxed">
                {sport.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isActive ? (
              <>
                <Link to="/tournaments">
                  <Button className="bg-lime-400 text-slate-950 hover:bg-lime-300 font-bold">
                    Badminton Tournaments
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </Button>
                </Link>
                <Link to="/live">
                  <Button variant="outline" className="border-slate-700 text-white hover:bg-slate-800">
                    <Radio className="h-4 w-4 mr-1.5 text-red-400 animate-pulse" />
                    Live Matches
                  </Button>
                </Link>
              </>
            ) : (
              <Button className="bg-blue-600 hover:bg-blue-500 text-white font-bold">
                <Bell className="h-4 w-4 mr-2" />
                Notify on Launch
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Conditional Content: Active vs Coming Soon */}
      {isActive ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                <Activity className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg font-bold">Official BWF Scoring</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-slate-600 leading-relaxed">
                Standard 3-game format to 21 points with 2-point lead and 30-point sudden death cap.
                Automated change of ends at 11 points in deciding set.
              </p>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2">
                <Layers className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg font-bold">Court & Referee System</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-slate-600 leading-relaxed">
                Assign matches to designated courts, monitor concurrent court scorecards,
                and empower dedicated match scorers with complete undo controls.
              </p>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <div className="h-10 w-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-2">
                <Radio className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg font-bold">Live Spectator Sync</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-slate-600 leading-relaxed">
                Spectators can tune in to live scoreboards from any device with zero reload,
                viewing game scores, serve positions, and chronological commentary.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 sm:p-12 text-center space-y-6">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-100 text-slate-400">
            {iconMap[sport.id] || <Trophy className="h-10 w-10" />}
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 font-bold">
              In Active Development
            </Badge>
            <h2 className="text-2xl font-black text-slate-900">
              {sport.name} Module is Coming Soon
            </h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              We are finalizing the custom scoring rules, tournament brackets, and live telemetry engine for {sport.name}.
              Currently, Badminton is our live flagship sport.
            </p>
          </div>

          <div className="max-w-md mx-auto pt-4 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Planned Features for {sport.name}:
            </h4>
            <div className="space-y-2 text-left">
              {sport.features.map((feat, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200/60">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 flex justify-center gap-3">
            <Link to="/sports/badminton">
              <Button className="bg-blue-600 hover:bg-blue-500 text-white font-bold">
                Experience Badminton Scoring Now
              </Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

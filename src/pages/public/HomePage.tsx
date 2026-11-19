import React from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Radio,
  Flame,
  Activity,
  ArrowRight,
  Shield,
  Zap,
  Users,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { SPORTS_LIST } from '../../config/sports';

export const HomePage: React.FC = () => {
  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-950 text-white py-16 sm:py-24 border-b border-slate-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(37,99,235,0.25),rgba(255,255,255,0))]" />
        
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
                Seamlessly manage badminton tournaments, real-time court allocations,
                player rosters, and live point-by-point public scoreboards with instant commentary.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3.5 pt-2">
                <Link to="/live">
                  <Button
                    size="lg"
                    className="bg-red-600 hover:bg-red-500 text-white font-bold shadow-lg shadow-red-600/30"
                  >
                    <Radio className="h-4 w-4 mr-1.5 animate-pulse" />
                    Watch Live Matches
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
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-2xl backdrop-blur-sm">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <Badge variant="live" className="text-[10px]">
                      LIVE
                    </Badge>
                    <span className="text-xs font-semibold text-slate-300">
                      Court 1 • Men's Singles Final
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 font-mono">Game 3 (Decider)</span>
                </div>

                <div className="py-6 space-y-4">
                  {/* Side A */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white text-sm">
                        VS
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-base">Viktor Axelsen</span>
                          <span className="h-2 w-2 rounded-full bg-lime-400" title="Serving" />
                        </div>
                        <span className="text-xs text-slate-400">DEN (Seed 1)</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">21, 18</span>
                      <span className="text-3xl font-black text-lime-400 font-mono">19</span>
                    </div>
                  </div>

                  {/* Side B */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-slate-800 flex items-center justify-center font-bold text-slate-300 text-sm">
                        LZ
                      </div>
                      <div>
                        <span className="font-bold text-white text-base">Lee Zii Jia</span>
                        <div className="text-xs text-slate-400">MAS (Seed 2)</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">19, 21</span>
                      <span className="text-3xl font-black text-slate-300 font-mono">18</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-3 flex items-center justify-between text-xs text-slate-400">
                  <span className="truncate max-w-[200px]">
                    Auto-Commentary: Smash winner down the line by Axelsen
                  </span>
                  <Link to="/live" className="text-blue-400 hover:text-blue-300 font-semibold shrink-0">
                    Open Board →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sports Categories Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <Badge variant="secondary" className="mb-2">
              Sports Directory
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Supported Disciplines
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Badminton is fully active with complete BWF scoring engine. Additional sports are currently in development.
            </p>
          </div>
          <Link to="/sports">
            <Button variant="outline" size="sm" className="font-semibold">
              View All Sports Catalog
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {SPORTS_LIST.map((sport) => (
            <Card
              key={sport.id}
              className={`relative overflow-hidden transition-all duration-200 hover:shadow-md ${
                sport.status === 'active'
                  ? 'border-blue-200 bg-white ring-1 ring-blue-500/20'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div
                    className={`h-11 w-11 rounded-xl flex items-center justify-center ${
                      sport.status === 'active'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {sport.status === 'active' ? (
                      <Activity className="h-6 w-6" />
                    ) : (
                      <Trophy className="h-6 w-6" />
                    )}
                  </div>
                  {sport.status === 'active' ? (
                    <Badge variant="success" className="font-bold">
                      ● Active Sport
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-slate-500 bg-slate-100">
                      Coming Soon
                    </Badge>
                  )}
                </div>
                <CardTitle className="mt-4 text-xl font-bold text-slate-900">
                  {sport.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-slate-600 leading-relaxed">
                  {sport.description}
                </p>
                <div className="pt-2 border-t border-slate-100">
                  <Link
                    to={`/sports/${sport.id}`}
                    className="inline-flex items-center text-sm font-bold text-blue-600 hover:text-blue-700"
                  >
                    {sport.status === 'active' ? 'Explore Badminton Engine' : 'View Coming Soon Page'}
                    <ArrowRight className="h-4 w-4 ml-1" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Featured Tournaments Preview */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-8 sm:p-12 text-white shadow-xl">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <Badge variant="accent" className="text-slate-950 font-bold">
                TOURNAMENT DIRECTORS & SCORERS
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                Ready to organize your next championship?
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                Create custom brackets, schedule matches to designated courts, assign official scorers,
                and broadcast live point-by-point telemetry to spectators worldwide.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/admin">
                <Button size="lg" className="bg-lime-400 text-slate-950 hover:bg-lime-300 font-black">
                  Enter Admin Console
                </Button>
              </Link>
              <Link to="/tournaments">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-slate-700 text-white hover:bg-slate-800"
                >
                  Browse Brackets
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

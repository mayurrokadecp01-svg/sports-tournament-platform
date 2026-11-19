import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Radio, Share2, Activity, Clock } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

export const MatchLivePage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/live"
          className="inline-flex items-center text-sm font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Live Center
        </Link>
        <Button variant="outline" size="sm" className="gap-1.5 text-xs font-semibold">
          <Share2 className="h-3.5 w-3.5" /> Share Scoreboard URL
        </Button>
      </div>

      {/* Main Scoreboard Display */}
      <div className="rounded-3xl bg-slate-950 text-white p-6 sm:p-10 shadow-2xl border border-slate-800">
        <div className="flex flex-wrap items-center justify-between pb-6 border-b border-slate-800 gap-4">
          <div className="flex items-center gap-3">
            <Badge variant="live" className="text-xs">
              LIVE BROADCAST
            </Badge>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              National Badminton Open 2026 • Court 1
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-mono text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Realtime Synced
            </span>
            <span>•</span>
            <span className="font-mono">Men's Singles Final</span>
          </div>
        </div>

        {/* Big Score Matrix */}
        <div className="py-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Side A */}
          <div className="md:col-span-5 flex items-center justify-between md:justify-start gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-2xl sm:text-3xl font-black text-white">Viktor Axelsen</h2>
                <span className="h-3 w-3 rounded-full bg-lime-400 animate-ping" title="Serving" />
              </div>
              <p className="text-xs text-slate-400 font-medium">DENMARK • Seed 1</p>
            </div>
            <div className="text-right md:ml-auto">
              <span className="text-5xl sm:text-6xl font-black font-mono text-lime-400">19</span>
            </div>
          </div>

          {/* Games Tracker / Status */}
          <div className="md:col-span-2 text-center py-4 md:py-0 border-y md:border-y-0 md:border-x border-slate-800 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Game 3 of 3
            </span>
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-900 rounded-lg border border-slate-700 text-xs font-mono text-slate-300">
              <span>(21-19)</span>
              <span>(18-21)</span>
            </div>
            <span className="text-[11px] text-amber-400 font-semibold block">Deciding Game</span>
          </div>

          {/* Side B */}
          <div className="md:col-span-5 flex items-center justify-between md:justify-end gap-4">
            <div className="text-left md:mr-auto">
              <span className="text-5xl sm:text-6xl font-black font-mono text-slate-300">18</span>
            </div>
            <div className="space-y-1 text-right">
              <h2 className="text-2xl sm:text-3xl font-black text-white">Lee Zii Jia</h2>
              <p className="text-xs text-slate-400 font-medium">MALAYSIA • Seed 2</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Link } from 'react-router-dom';
import { Radio, Activity, Eye, ArrowRight } from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';

export const LiveScoresPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="Live Match Center"
        description="Real-time point-by-point scoreboards, court positions, server indicators, and live commentary feeds."
        badge={
          <Badge variant="live" className="px-2.5 py-1">
            <Radio className="h-3.5 w-3.5 mr-1 animate-pulse" />
            2 MATCHES LIVE
          </Badge>
        }
      />

      {/* Live Match Card Example */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-blue-200 shadow-md bg-white overflow-hidden">
          <div className="bg-slate-900 px-5 py-3 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge variant="live" className="text-[10px]">
                LIVE
              </Badge>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Court 1 • Men's Singles Final
              </span>
            </div>
            <span className="text-xs font-mono text-emerald-400 font-bold">Game 3 • 19-18</span>
          </div>

          <CardContent className="p-6 space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-lime-500 animate-pulse" title="Serving" />
                  <div>
                    <h4 className="font-bold text-slate-900 text-base">Viktor Axelsen</h4>
                    <span className="text-xs text-slate-500">DEN • Seed 1</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400 font-mono">21, 18</span>
                  <span className="text-3xl font-black text-slate-900 font-mono">19</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-transparent" />
                  <div>
                    <h4 className="font-bold text-slate-900 text-base">Lee Zii Jia</h4>
                    <span className="text-xs text-slate-500">MAS • Seed 2</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400 font-mono">19, 21</span>
                  <span className="text-3xl font-black text-slate-700 font-mono">18</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500 truncate max-w-[240px]">
                Commentary: High intensity rally won by Axelsen with smash
              </span>
              <Link to="/live/match-1">
                <Button size="sm" className="bg-blue-600 hover:bg-blue-500 font-bold text-xs">
                  <Eye className="h-3.5 w-3.5 mr-1" />
                  Full Scoreboard
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

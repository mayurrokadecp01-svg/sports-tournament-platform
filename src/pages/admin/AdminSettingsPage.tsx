import React, { useState } from 'react';
import {
  Settings,
  Shield,
  Activity,
  Layers,
  Bell,
  Save,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

export const AdminSettingsPage: React.FC = () => {
  const [pointsPerGame, setPointsPerGame] = useState(21);
  const [pointCap, setPointCap] = useState(30);
  const [leadToWin, setLeadToWin] = useState(2);
  const [deciderSwapPoint, setDeciderSwapPoint] = useState(11);
  const [audioBeep, setAudioBeep] = useState(true);
  const [autoCommentary, setAutoCommentary] = useState(true);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Platform & Rules Configuration"
        description="Global BWF scoring rules parameters, court defaults, telemetry broadcast options, and audit logging."
      />

      <form onSubmit={handleSave} className="space-y-6">
        {/* Badminton Rule Settings */}
        <Card className="border-slate-200 bg-white">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Activity className="h-5 w-5 text-blue-600" />
              Official BWF Badminton Scoring Engine Defaults
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Points Per Game
                </label>
                <Input
                  type="number"
                  value={pointsPerGame}
                  onChange={(e) => setPointsPerGame(parseInt(e.target.value) || 21)}
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">Standard: 21 points</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Sudden Death Max Cap
                </label>
                <Input
                  type="number"
                  value={pointCap}
                  onChange={(e) => setPointCap(parseInt(e.target.value) || 30)}
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">BWF Cap: 30 points</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Deuce Margin Required
                </label>
                <Input
                  type="number"
                  value={leadToWin}
                  onChange={(e) => setLeadToWin(parseInt(e.target.value) || 2)}
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">Standard: 2-point lead</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Decider End Swap Point
                </label>
                <Input
                  type="number"
                  value={deciderSwapPoint}
                  onChange={(e) => setDeciderSwapPoint(parseInt(e.target.value) || 11)}
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">Standard: 11 points</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Live Scoring Console Features */}
        <Card className="border-slate-200 bg-white">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Settings className="h-5 w-5 text-blue-600" />
              Scorer Console & Spectator Telemetry
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div>
                <span className="text-xs font-bold text-slate-900 block">Automated Match Commentary</span>
                <span className="text-xs text-slate-500">
                  Generate instant commentary for milestones, deuces, game points, and end changes
                </span>
              </div>
              <input
                type="checkbox"
                checked={autoCommentary}
                onChange={(e) => setAutoCommentary(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div>
                <span className="text-xs font-bold text-slate-900 block">Audible Referee Beep</span>
                <span className="text-xs text-slate-500">
                  Play acoustic feedback cue when point is awarded or corrected
                </span>
              </div>
              <input
                type="checkbox"
                checked={audioBeep}
                onChange={(e) => setAudioBeep(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600"
              />
            </div>
          </CardContent>
        </Card>

        {/* Database & Backend Connectivity */}
        <Card className="border-slate-200 bg-white">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Database className="h-5 w-5 text-blue-600" />
              Backend Architecture & Storage Status
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-3 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <span>Database Engine:</span>
              <span className="font-semibold text-slate-900">PostgreSQL 16 (Normalized Schema)</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Row Level Security (RLS):</span>
              <Badge variant="success" className="text-[10px]">Least-Privilege Active</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Realtime Broadcast:</span>
              <Badge variant="secondary" className="text-[10px]">WebSocket Ready</Badge>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3 pt-2">
          {saved && (
            <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4" /> Preferences Saved!
            </span>
          )}
          <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            <Save className="h-4 w-4 mr-1.5" /> Save Configuration Defaults
          </Button>
        </div>
      </form>
    </div>
  );
};

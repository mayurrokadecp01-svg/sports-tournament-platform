import React, { useCallback, useEffect, useState } from 'react';
import {
  Settings,
  Activity,
  Save,
  CheckCircle2,
  Database,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { supabase } from '../../lib/supabase';
import {
  DEFAULT_PLATFORM_SETTINGS,
  getPlatformSettings,
  savePlatformSettings,
  type PlatformSettings,
} from '../../services/platformSettingsService';

export const AdminSettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const refreshSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setSettings(await getPlatformSettings());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load platform settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // This effect synchronizes a persisted settings snapshot and a Realtime channel.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshSettings();
    const channel = supabase
      .channel('nvsport-platform-settings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings' }, () => void refreshSettings())
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') void refreshSettings();
      });
    return () => { void supabase.removeChannel(channel); };
  }, [refreshSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      setSettings(await savePlatformSettings(settings, settings.updated_at));
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save platform settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Platform & Rules Configuration"
        description="Global BWF scoring rules parameters, court defaults, telemetry broadcast options, and audit logging."
      />

      <form onSubmit={handleSave} className="space-y-6">
        {loadError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mr-2 inline h-4 w-4" />{loadError}<button type="button" className="ml-2 underline" onClick={() => void refreshSettings()}>Retry</button></div>}
        {saveError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mr-2 inline h-4 w-4" />{saveError}</div>}
        {loading && <p role="status" className="text-sm text-slate-500">Loading settings from the database…</p>}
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
                  value={settings.points_per_game}
                  onChange={(e) => setSettings((current) => ({ ...current, points_per_game: Number(e.target.value) }))}
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">Standard: 21 points</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Sudden Death Max Cap
                </label>
                <Input
                  type="number"
                  value={settings.point_cap}
                  onChange={(e) => setSettings((current) => ({ ...current, point_cap: Number(e.target.value) }))}
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">BWF Cap: 30 points</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Deuce Margin Required
                </label>
                <Input
                  type="number"
                  value={settings.lead_to_win}
                  onChange={(e) => setSettings((current) => ({ ...current, lead_to_win: Number(e.target.value) }))}
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">Standard: 2-point lead</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Decider End Swap Point
                </label>
                <Input
                  type="number"
                  value={settings.decider_swap_point}
                  onChange={(e) => setSettings((current) => ({ ...current, decider_swap_point: Number(e.target.value) }))}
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
                checked={settings.auto_commentary}
                onChange={(e) => setSettings((current) => ({ ...current, auto_commentary: e.target.checked }))}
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
                checked={settings.audio_beep}
                onChange={(e) => setSettings((current) => ({ ...current, audio_beep: e.target.checked }))}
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
              <span>Settings database access:</span>
              <Badge variant={loadError ? 'outline' : 'success'} className="text-[10px]">{loadError ? 'Unavailable' : 'Available'}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Realtime Broadcast:</span>
              <Badge variant={realtimeConnected ? 'success' : 'outline'} className="text-[10px]">{realtimeConnected ? 'Connected' : 'Reconnecting'}</Badge>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3 pt-2">
          {saved && (
            <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4" /> Preferences Saved!
            </span>
          )}
          <Button type="submit" disabled={loading || saving || Boolean(loadError)} className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />} Save Configuration Defaults
          </Button>
        </div>
      </form>
    </div>
  );
};

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Layers,
  Radio,
  Clock,
  CheckCircle2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  ArrowRight,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';

export const AdminCourtsPage: React.FC = () => {
  const { courts, matches, addCourt, toggleCourtAvailability } = useTournament();
  const [modalOpen, setModalOpen] = useState(false);

  // Form states
  const [courtName, setCourtName] = useState('');
  const [courtNumber, setCourtNumber] = useState(courts.length + 1);

  const handleAddCourt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courtName.trim()) return;

    addCourt({
      tournament_id: 'tourney-1',
      name: courtName,
      court_number: courtNumber,
      is_available: true,
    });

    setCourtName('');
    setCourtNumber(courts.length + 2);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Court & Station Management"
        description="Monitor active match courts, set physical court availability, and assign queued fixtures to open stations."
        badge={
          <Badge variant="secondary" className="font-bold text-xs">
            {courts.length} COURTS CONFIGURED
          </Badge>
        }
        actions={
          <Button onClick={() => setModalOpen(true)} className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            <Plus className="h-4 w-4 mr-1.5" /> Add Court
          </Button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {courts.map((court) => {
          const liveMatch = matches.find((m) => m.court_id === court.id && m.status === 'live');
          const upcomingMatches = matches.filter((m) => m.court_id === court.id && m.status === 'scheduled');

          return (
            <Card
              key={court.id}
              className={`border-2 p-5 space-y-4 bg-white transition-all ${
                court.is_available ? 'border-slate-200' : 'border-amber-200 bg-amber-50/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">{court.name}</span>
                <button
                  onClick={() => toggleCourtAvailability(court.id)}
                  className={`text-xs font-bold px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer transition-colors ${
                    court.is_available
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                  }`}
                  title="Click to toggle availability"
                >
                  {court.is_available ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> Available
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-3 w-3" /> Maintenance
                    </>
                  )}
                </button>
              </div>

              {/* Ongoing Live Match on this court */}
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Current Court State:
                </span>
                {liveMatch ? (
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                      <Badge variant="live" className="text-[9px] px-1 py-0">LIVE</Badge>
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {liveMatch.round_name}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900">
                      {liveMatch.side_a.name} vs {liveMatch.side_b.name}
                    </div>
                    <div className="mt-2">
                      <Link to={`/admin/scoring/${liveMatch.id}`}>
                        <Button size="sm" className="w-full bg-slate-900 hover:bg-slate-800 text-[11px] h-7 font-bold">
                          Umpire Desk <ArrowRight className="h-3 w-3 ml-1" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 py-1">
                    No match currently in progress. Station is open for upcoming rotation.
                  </div>
                )}
              </div>

              {/* Upcoming Queue */}
              <div className="text-xs text-slate-600 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400">Scheduled Queue:</span>
                {upcomingMatches.length === 0 ? (
                  <p className="text-slate-400 text-[11px]">0 matches in queue</p>
                ) : (
                  upcomingMatches.map((um) => (
                    <div key={um.id} className="text-[11px] text-slate-700 truncate">
                      • {um.side_a.name} vs {um.side_b.name} ({new Date(um.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                    </div>
                  ))
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Add Court Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Physical Court Station"
        description="Configure a new court identifier within the tournament venue."
      >
        <form onSubmit={handleAddCourt} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Court Name *
            </label>
            <Input
              value={courtName}
              onChange={(e) => setCourtName(e.target.value)}
              placeholder="e.g. Court 5 (West Arena)"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Court Number *
            </label>
            <Input
              type="number"
              min={1}
              value={courtNumber}
              onChange={(e) => setCourtNumber(parseInt(e.target.value) || 1)}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold">
              Add Court
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

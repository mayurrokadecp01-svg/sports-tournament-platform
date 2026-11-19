import React, { useState } from 'react';
import { Plus, Shield, Users, Trash2, CheckCircle2 } from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';

export const AdminTeamsPage: React.FC = () => {
  const { teams, players, addTeam } = useTournament();
  const [modalOpen, setModalOpen] = useState(false);

  // Form states
  const [teamName, setTeamName] = useState('');
  const [category, setCategory] = useState('mens_doubles');
  const [player1Id, setPlayer1Id] = useState(players[0]?.id || '');
  const [player2Id, setPlayer2Id] = useState(players[1]?.id || '');
  const [seed, setSeed] = useState<number | undefined>(1);

  const handleCreateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (player1Id === player2Id) {
      alert('A doubles pair must consist of two different players.');
      return;
    }

    const p1 = players.find((p) => p.id === player1Id);
    const p2 = players.find((p) => p.id === player2Id);
    const name = teamName.trim() || `${p1?.full_name} / ${p2?.full_name}`;

    addTeam({
      name,
      category,
      player_ids: [player1Id, player2Id],
      seed,
    });

    setTeamName('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doubles Teams & Pairs"
        description="Pair registered singles players into Men's Doubles, Women's Doubles, and Mixed Doubles partnerships."
        badge={
          <Badge variant="secondary" className="font-bold text-xs">
            {teams.length} PAIRS
          </Badge>
        }
        actions={
          <Button onClick={() => setModalOpen(true)} className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            <Plus className="h-4 w-4 mr-1.5" /> Create Doubles Pair
          </Button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {teams.map((t) => {
          const pairPlayers = players.filter((p) => t.player_ids.includes(p.id));

          return (
            <Card key={t.id} className="border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <Badge variant="secondary" className="font-bold text-[10px]">
                  {t.category.replace('_', ' ').toUpperCase()}
                </Badge>
                {t.seed && (
                  <Badge variant="accent" className="font-bold text-[10px] text-slate-950">
                    Seed #{t.seed}
                  </Badge>
                )}
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-base">{t.name}</h3>
                <div className="mt-2 space-y-1.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  {pairPlayers.map((p, idx) => (
                    <div key={p.id} className="flex items-center justify-between">
                      <span className="font-medium">
                        Player {idx + 1}: {p.full_name}
                      </span>
                      <span className="font-mono text-slate-400 text-[11px]">{p.player_identifier}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1 text-emerald-600 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Registered for Doubles
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Create Team Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Form Doubles Partnership"
        description="Select two athletes from the player registry to combine into a team entry."
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Doubles Pair Display Name (Optional)
            </label>
            <Input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. Rankireddy / Shetty (Leave blank for auto)"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
            >
              <option value="mens_doubles">Men's Doubles</option>
              <option value="womens_doubles">Women's Doubles</option>
              <option value="mixed_doubles">Mixed Doubles</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Player 1 *</label>
              <select
                value={player1Id}
                onChange={(e) => setPlayer1Id(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.player_identifier})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Player 2 *</label>
              <select
                value={player2Id}
                onChange={(e) => setPlayer2Id(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.player_identifier})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Pair Tournament Seed</label>
            <Input
              type="number"
              min={1}
              max={16}
              value={seed ?? ''}
              onChange={(e) => setSeed(e.target.value ? parseInt(e.target.value) : undefined)}
              placeholder="e.g. 1"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold">
              Form Pair
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

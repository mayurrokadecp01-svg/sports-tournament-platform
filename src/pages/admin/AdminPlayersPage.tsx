import React, { useState, useMemo } from 'react';
import {
  Plus,
  Users,
  Search,
  Filter,
  Edit2,
  Trash2,
  Medal,
  Activity,
  CheckCircle2,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Player, Gender, PlayerStatus } from '../../types/player';

export const AdminPlayersPage: React.FC = () => {
  const { players, addPlayer, updatePlayer, deletePlayer } = useTournament();
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [playerIdentifier, setPlayerIdentifier] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('India');
  const [ranking, setRanking] = useState<number | undefined>(undefined);
  const [seed, setSeed] = useState<number | undefined>(undefined);
  const [club, setClub] = useState('');
  const [status, setStatus] = useState<PlayerStatus>('active');

  const openRegisterModal = () => {
    setEditingPlayer(null);
    setFullName('');
    setGender('male');
    setPlayerIdentifier(`BWF-${Math.floor(10000 + Math.random() * 90000)}`);
    setCity('');
    setCountry('India');
    setRanking(undefined);
    setSeed(undefined);
    setClub('');
    setStatus('active');
    setModalOpen(true);
  };

  const openEditModal = (p: Player) => {
    setEditingPlayer(p);
    setFullName(p.full_name);
    setGender(p.gender);
    setPlayerIdentifier(p.player_identifier);
    setCity(p.city);
    setCountry(p.country || 'India');
    setRanking(p.ranking);
    setSeed(p.seed);
    setClub(p.club || '');
    setStatus(p.status);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !city.trim() || !playerIdentifier.trim()) {
      alert('Please fill out Full Name, Player Identifier, and City.');
      return;
    }

    if (editingPlayer) {
      updatePlayer(editingPlayer.id, {
        full_name: fullName,
        gender,
        player_identifier: playerIdentifier,
        city,
        country,
        ranking,
        seed,
        club,
        status,
      });
    } else {
      addPlayer({
        full_name: fullName,
        gender,
        player_identifier: playerIdentifier,
        city,
        country,
        ranking,
        seed,
        club,
        status,
      });
    }

    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    return players.filter((p) => {
      const matchesSearch =
        p.full_name.toLowerCase().includes(search.toLowerCase()) ||
        p.player_identifier.toLowerCase().includes(search.toLowerCase()) ||
        p.city.toLowerCase().includes(search.toLowerCase()) ||
        (p.club && p.club.toLowerCase().includes(search.toLowerCase()));
      const matchesGender = genderFilter === 'all' || p.gender === genderFilter;
      return matchesSearch && matchesGender;
    });
  }, [players, search, genderFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Player Registry"
        description="Athlete roster, official national/BWF identifiers, tournament seeding, and club affiliations."
        badge={
          <Badge variant="secondary" className="font-bold text-xs">
            {players.length} PLAYERS
          </Badge>
        }
        actions={
          <Button onClick={openRegisterModal} className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            <Plus className="h-4 w-4 mr-1.5" /> Register Player
          </Button>
        }
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center bg-white p-4 rounded-2xl border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID (e.g. BWF-25831), city, or club..."
            className="pl-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          {['all', 'male', 'female'].map((g) => (
            <button
              key={g}
              onClick={() => setGenderFilter(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                genderFilter === g
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {g === 'all' ? 'All Genders' : g}
            </button>
          ))}
        </div>
      </div>

      {/* Players List Table */}
      <Card className="border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
              <tr>
                <th className="p-4">Player</th>
                <th className="p-4">Identifier / ID</th>
                <th className="p-4">Gender</th>
                <th className="p-4">City / Nation</th>
                <th className="p-4">Seed / Rank</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0">
                        {p.full_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 text-sm block">
                          {p.full_name}
                        </span>
                        <span className="text-[11px] text-slate-400">{p.club || 'Independent'}</span>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 font-mono font-semibold text-slate-700">
                    {p.player_identifier}
                  </td>
                  <td className="p-4 capitalize text-slate-600">
                    {p.gender}
                  </td>
                  <td className="p-4 text-slate-700">
                    {p.city}, {p.country}
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {p.seed && (
                        <Badge variant="accent" className="text-[9px] px-1.5 py-0 text-slate-950 font-bold">
                          Seed #{p.seed}
                        </Badge>
                      )}
                      {p.ranking && (
                        <span className="text-slate-500">Rank #{p.ranking}</span>
                      )}
                    </div>
                  </td>
                  <td className="p-4">
                    <Badge variant={p.status === 'active' ? 'success' : 'outline'} className="text-[10px]">
                      {p.status.toUpperCase()}
                    </Badge>
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(p)}
                        className="h-8 w-8 p-0 text-slate-600 hover:text-slate-900"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (confirm(`Delete player ${p.full_name}?`)) {
                            deletePlayer(p.id);
                          }
                        }}
                        className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Register / Edit Player Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPlayer ? 'Edit Player Record' : 'Register New Athlete'}
        description="Enter athlete details, license identifiers, club affiliation, and seeding."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Full Name *
            </label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Lakshya Sen"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Gender *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">License / BWF ID *</label>
              <Input
                value={playerIdentifier}
                onChange={(e) => setPlayerIdentifier(e.target.value)}
                placeholder="e.g. BWF-25831"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">City *</label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Country</label>
              <Input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Country"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Tournament Seed</label>
              <Input
                type="number"
                min={1}
                max={32}
                value={seed ?? ''}
                onChange={(e) => setSeed(e.target.value ? parseInt(e.target.value) : undefined)}
                placeholder="e.g. 1"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Official Ranking</label>
              <Input
                type="number"
                min={1}
                value={ranking ?? ''}
                onChange={(e) => setRanking(e.target.value ? parseInt(e.target.value) : undefined)}
                placeholder="e.g. 8"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Club / Academy</label>
            <Input
              value={club}
              onChange={(e) => setClub(e.target.value)}
              placeholder="e.g. Prakash Padukone Badminton Academy"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold">
              {editingPlayer ? 'Save Changes' : 'Register Player'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Plus,
  UserCheck,
  Shield,
  Mail,
  Building,
  Phone,
  Search,
  CheckCircle2,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { UserRole } from '../../types/user';

export const AdminUsersPage: React.FC = () => {
  const { users, inviteUser, updateUserRole } = useTournament();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  // Form states
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('scorer');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !fullName.trim()) {
      alert('Please fill out Email and Full Name.');
      return;
    }

    inviteUser({
      email: email.trim(),
      full_name: fullName.trim(),
      role,
      organization: organization.trim(),
      phone: phone.trim(),
    });

    setEmail('');
    setFullName('');
    setOrganization('');
    setPhone('');
    setRole('scorer');
    setModalOpen(false);
  };

  const filtered = users.filter(
    (u) =>
      u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.organization && u.organization.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Role-Based Access Control"
        description="Manage platform administrators, tournament directors, official umpires/scorers, and spectator access privileges."
        badge={
          <Badge variant="secondary" className="font-bold text-xs">
            {users.length} PLATFORM USERS
          </Badge>
        }
        actions={
          <Button onClick={() => setModalOpen(true)} className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            <Plus className="h-4 w-4 mr-1.5" /> Invite User
          </Button>
        }
      />

      {/* Filter and Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or organization..."
            className="pl-9 text-xs"
          />
        </div>
        <span className="text-xs text-slate-500 font-semibold">{filtered.length} Users</span>
      </div>

      {/* Users Table */}
      <Card className="border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
              <tr>
                <th className="p-4">User</th>
                <th className="p-4">Email</th>
                <th className="p-4">Organization</th>
                <th className="p-4">Role Privileges</th>
                <th className="p-4 text-right">Change Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center shrink-0">
                        {u.full_name.slice(0, 2).toUpperCase()}
                      </div>
                      <span className="font-bold text-slate-900 text-sm">
                        {u.full_name}
                      </span>
                    </div>
                  </td>
                  <td className="p-4 text-slate-600 font-mono">
                    {u.email}
                  </td>
                  <td className="p-4 text-slate-600">
                    {u.organization || 'Independent'}
                  </td>
                  <td className="p-4">
                    <Badge
                      variant={
                        u.role === 'super_admin'
                          ? 'default'
                          : u.role === 'tournament_admin'
                          ? 'secondary'
                          : u.role === 'scorer'
                          ? 'accent'
                          : 'outline'
                      }
                      className="text-[10px] font-bold uppercase"
                    >
                      {u.role.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="p-4 text-right">
                    <select
                      value={u.role}
                      onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                      className="text-xs rounded-lg border border-slate-300 bg-white p-1.5 font-semibold text-slate-800"
                    >
                      <option value="super_admin">Super Admin</option>
                      <option value="tournament_admin">Tournament Admin</option>
                      <option value="scorer">Official Scorer</option>
                      <option value="spectator">Spectator (Read-Only)</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Invite User Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Invite Platform User"
        description="Add a tournament administrator, court umpire, or team coordinator to the platform."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Full Name *
            </label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Meenakshi Sunderam"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Email Address *
            </label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. umpire.sunderam@badmintonreferee.org"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Role *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="scorer">Official Scorer / Umpire</option>
                <option value="tournament_admin">Tournament Admin</option>
                <option value="super_admin">Super Admin</option>
                <option value="spectator">Spectator</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Organization</label>
              <Input
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. BWF Umpires Guild"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Phone Number (Optional)</label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold">
              Grant Access
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

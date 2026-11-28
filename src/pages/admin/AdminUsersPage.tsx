import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, RefreshCw, Search, ShieldCheck, Users, X } from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Alert, AlertDescription, AlertTitle } from '../../components/ui/alert';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { useTournament } from '../../context/TournamentContext';
import { supabase } from '../../lib/supabase';
import { getAccessRequests, reviewAccessRequest, type AccessRequest } from '../../services/accessRequestService';

function formatCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString();
}

export const AdminUsersPage: React.FC = () => {
  const { users, usersLoading, usersError, refreshUsers } = useTournament();
  const [search, setSearch] = useState('');
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const refreshRequests = useCallback(async () => {
    setRequestsLoading(true);
    setRequestsError(null);
    try { setRequests(await getAccessRequests()); }
    catch (error) { setRequestsError(error instanceof Error ? error.message : 'Unable to load access requests.'); }
    finally { setRequestsLoading(false); }
  }, []);

  useEffect(() => {
    void refreshRequests();
    const channel = supabase.channel('nvsport-admin-access-requests')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'access_requests' }, () => void refreshRequests())
      .subscribe((status) => { if (status === 'SUBSCRIBED') void refreshRequests(); });
    return () => { void supabase.removeChannel(channel); };
  }, [refreshRequests]);

  const usersById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
  const reviewRequest = async (request: AccessRequest, decision: 'approved' | 'rejected') => {
    setReviewingId(request.id);
    setReviewError(null);
    try {
      const saved = await reviewAccessRequest(request.id, decision, '');
      setRequests((current) => current.map((item) => item.id === saved.id ? saved : item));
      await refreshUsers();
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : 'Unable to review access request.');
    } finally { setReviewingId(null); }
  };

  const normalizedSearch = search.trim().toLowerCase();
  const filteredUsers = users.filter(
    (user) =>
      user.full_name.toLowerCase().includes(normalizedSearch) ||
      (user.email?.toLowerCase().includes(normalizedSearch) ?? false)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Role-Based Access Control"
        description="View registered platform accounts and their database-assigned roles."
        badge={
          <Badge variant="secondary" className="font-bold text-xs">
            {users.length} REGISTERED USERS
          </Badge>
        }
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900"><ShieldCheck className="h-4 w-4 text-blue-600" />Access requests</h2>
            <p className="text-xs text-slate-500">Approvals change the account role through a secured database operation.</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void refreshRequests()} disabled={requestsLoading}><RefreshCw className="h-3.5 w-3.5" />Refresh</Button>
        </div>
        {requestsError && <Alert variant="destructive"><AlertTitle>Unable to load access requests</AlertTitle><AlertDescription>{requestsError}</AlertDescription></Alert>}
        {reviewError && <Alert variant="destructive"><AlertTitle>Request review failed</AlertTitle><AlertDescription>{reviewError}</AlertDescription></Alert>}
        {requestsLoading && requests.length === 0 ? <Card className="p-5 text-sm text-slate-500">Loading access requests…</Card> : (
          <div className="space-y-2">
            {requests.filter((request) => request.status === 'pending').map((request) => {
              const requester = usersById.get(request.user_id);
              return <Card key={request.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{requester?.full_name || requester?.email || 'Registered user'} <Badge variant="secondary" className="ml-2 text-[10px]">{request.requested_role.replace('_', ' ')}</Badge></p>
                  {request.message && <p className="mt-1 text-sm text-slate-600">{request.message}</p>}
                  <time className="mt-1 block text-[11px] text-slate-400">Submitted {formatCreatedAt(request.created_at)}</time>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={reviewingId !== null} onClick={() => void reviewRequest(request, 'approved')}>
                    {reviewingId === request.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Approve
                  </Button>
                  <Button size="sm" variant="outline" disabled={reviewingId !== null} onClick={() => void reviewRequest(request, 'rejected')}><X className="h-3.5 w-3.5" />Reject</Button>
                </div>
              </Card>;
            })}
            {!requestsLoading && !requestsError && requests.filter((request) => request.status === 'pending').length === 0 && <Card className="p-5 text-sm text-slate-500">No pending access requests.</Card>}
          </div>
        )}
      </section>

      <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            aria-label="Search users"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or email..."
            className="pl-9 text-xs"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500">
          {filteredUsers.length} Users
        </span>
      </div>

      {usersError && (
        <Alert variant="destructive">
          <AlertTitle>Unable to load users</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{usersError}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refreshUsers()}
              disabled={usersLoading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {usersLoading && users.length === 0 ? (
        <Card className="flex items-center justify-center gap-2 p-10 text-sm font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading registered users…
        </Card>
      ) : users.length === 0 && usersError ? null : !usersError && filteredUsers.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-10 text-center">
          <Users className="mb-3 h-8 w-8 text-slate-300" />
          <p className="font-bold text-slate-700">
            {users.length === 0 ? 'No registered users yet.' : 'No users match your search.'}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="p-4">User</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Registered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((user) => {
                  const displayName = user.full_name.trim() || 'Unnamed user';
                  const initials = displayName.slice(0, 2).toUpperCase();

                  return (
                    <tr key={user.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="p-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 font-bold text-white">
                            {initials}
                          </div>
                          <span className="text-sm font-bold text-slate-900">
                            {displayName}
                          </span>
                        </div>
                      </td>
                      <td className="p-4 font-mono text-slate-600">
                        {user.email ?? 'Not provided'}
                      </td>
                      <td className="p-4">
                        <Badge
                          variant={
                            user.role === 'super_admin'
                              ? 'default'
                              : user.role === 'tournament_admin'
                                ? 'secondary'
                                : user.role === 'scorer'
                                  ? 'accent'
                                  : 'outline'
                          }
                          className="text-[10px] font-bold uppercase"
                        >
                          {user.role.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="p-4 text-slate-600">
                        {formatCreatedAt(user.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};

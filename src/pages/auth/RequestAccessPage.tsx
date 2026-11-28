import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { createAccessRequest, getAccessRequests, type AccessRequest, type RequestedRole } from '../../services/accessRequestService';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

function statusLabel(request: AccessRequest): string {
  return request.status === 'pending' ? 'Awaiting review' : request.status === 'approved' ? 'Approved' : 'Declined';
}

export const RequestAccessPage: React.FC = () => {
  const { user, role, profileError } = useAuth();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [requestedRole, setRequestedRole] = useState<RequestedRole>('tournament_admin');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setRequests(await getAccessRequests()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load access requests.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    void refresh();
    const channel = supabase.channel(`access-request-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'access_requests', filter: `user_id=eq.${user.id}` }, () => void refresh())
      .subscribe((status) => { if (status === 'SUBSCRIBED') void refresh(); });
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, refresh]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError(null);
    setSent(false);
    try {
      const saved = await createAccessRequest(requestedRole, message);
      setRequests((current) => [saved, ...current.filter((request) => request.id !== saved.id)]);
      setSent(true);
      setMessage('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to submit the access request.');
    } finally { setSending(false); }
  };

  const pending = requests.some((request) => request.status === 'pending');
  const canRequest = role === 'spectator';

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="border-b border-slate-100">
          <CardTitle className="flex items-center gap-2 text-xl"><ShieldCheck className="h-5 w-5 text-blue-600" />Request Platform Access</CardTitle>
          <p className="text-sm text-slate-500">A Super Admin reviews every request. Your account remains a spectator until approval.</p>
        </CardHeader>
        <CardContent className="space-y-6 p-6">
          {profileError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Your application profile could not be verified: {profileError}</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mr-1 inline h-4 w-4" />{error} <button className="ml-2 underline" onClick={() => void refresh()}>Retry</button></p>}
          {sent && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mr-1 inline h-4 w-4" />Request sent and saved.</p>}

          {loading ? <p role="status" className="text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading your requests…</p> : (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800">Your requests</h2>
              {requests.length === 0 ? <p className="text-sm text-slate-500">You have not submitted an access request.</p> : requests.map((request) => (
                <article key={request.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold capitalize text-slate-800">{request.requested_role.replace('_', ' ')}</span>
                    <span className="text-xs font-bold text-blue-700">{statusLabel(request)}</span>
                  </div>
                  {request.message && <p className="mt-2 text-sm text-slate-600">{request.message}</p>}
                  {request.review_note && <p className="mt-2 text-xs text-slate-500">Review note: {request.review_note}</p>}
                  <time className="mt-2 block text-[11px] text-slate-400">Requested {new Date(request.created_at).toLocaleString()}</time>
                </article>
              ))}
            </section>
          )}

          {canRequest && !pending && !loading && (
            <form onSubmit={(event) => void submit(event)} className="space-y-4 border-t border-slate-100 pt-5">
              <label className="block space-y-1 text-sm font-semibold text-slate-700">
                Requested role
                <select value={requestedRole} onChange={(event) => setRequestedRole(event.target.value as RequestedRole)} className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                  <option value="tournament_admin">Tournament Admin</option>
                  <option value="scorer">Scorer</option>
                </select>
              </label>
              <label className="block space-y-1 text-sm font-semibold text-slate-700">
                Why do you need access? (optional)
                <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} rows={4} className="block w-full rounded-lg border border-slate-300 p-3 text-sm font-normal" />
              </label>
              <Button type="submit" disabled={sending || Boolean(profileError)}>{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Send access request</Button>
            </form>
          )}
          {!canRequest && !loading && !profileError && <p className="border-t border-slate-100 pt-5 text-sm text-slate-500">Your current role is {role ?? 'unassigned'}. Only spectator accounts may request an elevated role.</p>}
        </CardContent>
      </Card>
    </main>
  );
};

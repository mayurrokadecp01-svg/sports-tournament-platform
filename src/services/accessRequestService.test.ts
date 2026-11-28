import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, rpcMock, query, getUserMock } = vi.hoisted(() => {
  const query = { select: vi.fn(), order: vi.fn(), insert: vi.fn(), single: vi.fn() };
  return { fromMock: vi.fn(), rpcMock: vi.fn(), query, getUserMock: vi.fn() };
});

vi.mock('../lib/supabase', () => ({
  supabase: { from: fromMock, rpc: rpcMock, auth: { getUser: getUserMock } },
}));

import { createAccessRequest, getAccessRequests, reviewAccessRequest } from './accessRequestService';

const request = {
  id: 'request-1',
  user_id: 'user-1',
  requested_role: 'scorer',
  message: 'I will score the event',
  status: 'pending',
  reviewed_by: null,
  reviewed_at: null,
  review_note: null,
  created_at: '2026-11-21T12:00:00Z',
};

describe('accessRequestService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [request], error: null });
    query.insert.mockReturnValue(query);
    query.single.mockResolvedValue({ data: request, error: null });
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    rpcMock.mockResolvedValue({ data: { ...request, status: 'approved' }, error: null });
  });

  it('loads only through the RLS-protected access request table', async () => {
    await expect(getAccessRequests()).resolves.toMatchObject([{ id: 'request-1', status: 'pending' }]);
    expect(fromMock).toHaveBeenCalledWith('access_requests');
    expect(query.select).toHaveBeenCalledWith(expect.stringContaining('requested_role'));
  });

  it('creates a request for the authenticated user and reports the confirmed row', async () => {
    await expect(createAccessRequest('scorer', '  I will score the event  ')).resolves.toMatchObject(request);
    expect(query.insert).toHaveBeenCalledWith({
      user_id: 'user-1', requested_role: 'scorer', message: 'I will score the event',
    });
  });

  it('reviews access only through the database approval RPC', async () => {
    await expect(reviewAccessRequest('request-1', 'approved', '  Good to go  ')).resolves.toMatchObject({ status: 'approved' });
    expect(rpcMock).toHaveBeenCalledWith('review_access_request', {
      p_request_id: 'request-1', p_decision: 'approved', p_review_note: 'Good to go',
    });
  });

  it('rejects invalid requested roles before issuing a database write', async () => {
    await expect(createAccessRequest('super_admin' as never, '')).rejects.toThrow('valid access role');
    expect(fromMock).not.toHaveBeenCalled();
  });
});

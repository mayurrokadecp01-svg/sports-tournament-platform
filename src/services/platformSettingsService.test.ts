import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, query, getUserMock } = vi.hoisted(() => {
  const query = { select: vi.fn(), eq: vi.fn(), single: vi.fn(), update: vi.fn() };
  return { fromMock: vi.fn(), query, getUserMock: vi.fn() };
});

vi.mock('../lib/supabase', () => ({
  supabase: { from: fromMock, auth: { getUser: getUserMock } },
}));

import { getPlatformSettings, savePlatformSettings } from './platformSettingsService';

const savedSettings = {
  id: true,
  points_per_game: 21,
  point_cap: 30,
  lead_to_win: 2,
  decider_swap_point: 11,
  audio_beep: true,
  auto_commentary: false,
  updated_at: '2026-11-21T12:00:00Z',
  updated_by: 'admin-1',
};

describe('platformSettingsService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.update.mockReturnValue(query);
    query.single.mockResolvedValue({ data: savedSettings, error: null });
    getUserMock.mockResolvedValue({ data: { user: { id: 'admin-1' } }, error: null });
  });

  it('reads settings from the singleton database row', async () => {
    await expect(getPlatformSettings()).resolves.toMatchObject({ point_cap: 30, auto_commentary: false });
    expect(fromMock).toHaveBeenCalledWith('platform_settings');
    expect(query.eq).toHaveBeenCalledWith('id', true);
  });

  it('writes settings and returns the confirmed database row', async () => {
    const settings = {
      points_per_game: 21,
      point_cap: 30,
      lead_to_win: 2,
      decider_swap_point: 11,
      audio_beep: false,
      auto_commentary: true,
    };
    await expect(savePlatformSettings(settings, savedSettings.updated_at)).resolves.toMatchObject({
      points_per_game: 21,
      point_cap: 30,
      lead_to_win: 2,
      decider_swap_point: 11,
      audio_beep: true,
      auto_commentary: false,
      updated_by: 'admin-1',
    });
    expect(query.update).toHaveBeenCalledWith({ ...settings, updated_by: 'admin-1' });
  });

  it('rejects invalid rule combinations before issuing a write', async () => {
    await expect(savePlatformSettings({
      points_per_game: 21,
      point_cap: 21,
      lead_to_win: 2,
      decider_swap_point: 11,
      audio_beep: true,
      auto_commentary: true,
    }, savedSettings.updated_at)).rejects.toThrow('point cap');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('reports a concurrent settings update instead of silently overwriting it', async () => {
    query.single.mockResolvedValueOnce({
      data: null,
      error: { code: 'PGRST116', message: 'The result contains 0 rows' },
    });
    await expect(savePlatformSettings({
      points_per_game: 21,
      point_cap: 30,
      lead_to_win: 2,
      decider_swap_point: 11,
      audio_beep: true,
      auto_commentary: false,
    }, 'stale-version')).rejects.toThrow('changed elsewhere');
  });
});

export type UserRole = 'super_admin' | 'tournament_admin' | 'scorer' | 'spectator';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string;
  role: UserRole;
  phone?: string;
  organization?: string;
  created_at: string;
  updated_at: string;
}

export type SportId = 'badminton' | 'cricket' | 'football' | 'basketball' | 'tennis' | 'table-tennis' | 'volleyball';

export type SportStatus = 'active' | 'coming-soon';

export interface SportInfo {
  id: SportId;
  name: string;
  slug: string;
  status: SportStatus;
  description: string;
  category: 'racquet' | 'team' | 'ball' | 'individual';
  icon: string;
  badge?: string;
  features: string[];
}

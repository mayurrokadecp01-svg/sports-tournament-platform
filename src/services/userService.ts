import { supabase } from '../lib/supabase';
import type { UserRole } from '../types/user';

const USER_COLUMNS = 'id, email, full_name, role, created_at';

const USER_ROLE_VALUES: Record<UserRole, true> = {
  super_admin: true,
  tournament_admin: true,
  scorer: true,
  spectator: true,
};

export interface ManagedUser {
  id: string;
  email: string | null;
  full_name: string;
  role: UserRole;
  created_at: string;
}

type SupabaseFailure = {
  code?: string;
  message?: string;
  status?: number;
  name?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(USER_ROLE_VALUES, value)
  );
}

function requiredString(
  row: Record<string, unknown>,
  field: string
): string {
  const value = row[field];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`The database returned an invalid user ${field}.`);
  }
  return value;
}

function mapProfileRow(value: unknown): ManagedUser {
  if (!isRecord(value)) {
    throw new Error('The database returned an invalid user profile.');
  }

  const email = value.email;
  if (email !== null && typeof email !== 'string') {
    throw new Error('The database returned an invalid user email.');
  }
  if (!isUserRole(value.role)) {
    throw new Error('The database returned an invalid user role.');
  }

  return {
    id: requiredString(value, 'id'),
    email,
    full_name: requiredString(value, 'full_name'),
    role: value.role,
    created_at: requiredString(value, 'created_at'),
  };
}

function mapSupabaseError(error: SupabaseFailure): Error {
  const code = error.code?.toUpperCase();
  const message = error.message?.toLowerCase() ?? '';

  if (code === '42501' && message.includes('row-level security')) {
    return new Error(
      'The database row policy denied access to user profiles. Sign in with a Super Admin account.'
    );
  }
  if (code === '42501') {
    return new Error(
      'Database privileges do not allow profile listing. Verify the deployed profile SELECT grant.'
    );
  }
  if (
    error.status === 401 ||
    code === 'PGRST301' ||
    message.includes('jwt') ||
    message.includes('not authenticated')
  ) {
    return new Error('Your session is not valid. Sign in again and retry.');
  }
  if (
    error.name?.toLowerCase() === 'typeerror' ||
    message.includes('failed to fetch') ||
    message.includes('network')
  ) {
    return new Error('Unable to reach the database. Check your connection and try again.');
  }
  return new Error('Unable to load registered users. Please try again.');
}

export async function getUsers(): Promise<ManagedUser[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select(USER_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) {
    throw mapSupabaseError(error);
  }

  const rows: unknown = data;
  if (!Array.isArray(rows)) {
    throw new Error('The database returned an invalid user list.');
  }
  return rows.map(mapProfileRow);
}

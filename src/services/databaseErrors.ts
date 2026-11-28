export interface DatabaseFailure {
  code?: string;
  message?: string;
  status?: number;
  name?: string;
}

export function mapDatabaseError(
  error: DatabaseFailure,
  entity: string,
  operation: string
): Error {
  const code = error.code?.toUpperCase();
  const message = error.message?.trim();
  const normalizedMessage = message?.toLowerCase() ?? '';

  if (code === '42501') {
    return new Error(
      `The database denied this ${entity} ${operation}. Existing RLS and grants allow Super Admins or the owning Tournament Admin only.`
    );
  }
  if (code === '23505') {
    return new Error(`A conflicting ${entity} record already exists.`);
  }
  if (code === '23503') {
    return new Error(
      `This ${entity} cannot be ${operation} because related database records depend on it.`
    );
  }
  if (code === '23514' || code === '22023' || code === 'P0002') {
    return new Error(message || `The database rejected this ${entity} ${operation}.`);
  }
  if (
    error.status === 401 ||
    code === 'PGRST301' ||
    normalizedMessage.includes('jwt') ||
    normalizedMessage.includes('not authenticated')
  ) {
    return new Error('Your session is not valid. Sign in again and retry.');
  }
  if (
    error.name?.toLowerCase() === 'typeerror' ||
    normalizedMessage.includes('failed to fetch') ||
    normalizedMessage.includes('network')
  ) {
    return new Error('Unable to reach the database. Check your connection and try again.');
  }

  return new Error(message || `Unable to ${operation} ${entity}. Please try again.`);
}

export function raiseDatabaseError(
  error: DatabaseFailure | null,
  entity: string,
  operation: string
): void {
  if (error) {
    throw mapDatabaseError(error, entity, operation);
  }
}

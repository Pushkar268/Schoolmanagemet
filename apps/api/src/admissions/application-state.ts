import type { ApplicationStatus } from '@school/types';

export type ApplicationAction =
  'edit' | 'approve' | 'reject' | 'withdraw' | 'admit' | 'attach_document';

const ALLOWED: Record<ApplicationAction, readonly ApplicationStatus[]> = {
  edit: ['submitted'],
  approve: ['submitted'],
  reject: ['submitted'],
  withdraw: ['submitted', 'approved'],
  admit: ['approved'],
  attach_document: ['submitted', 'approved'],
};

const RESULT: Partial<Record<ApplicationAction, ApplicationStatus>> = {
  approve: 'approved',
  reject: 'rejected',
  withdraw: 'withdrawn',
  admit: 'admitted',
};

/**
 * The application state machine (ADR-004):
 *   submitted -> approved | rejected | withdrawn
 *   approved  -> admitted | withdrawn
 * Returns the new status, the same status for actions that do not move it,
 * or null when the action is not allowed now.
 */
export function applicationTransition(
  status: ApplicationStatus,
  action: ApplicationAction,
): ApplicationStatus | null {
  if (!ALLOWED[action].includes(status)) return null;
  return RESULT[action] ?? status;
}

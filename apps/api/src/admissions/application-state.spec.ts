import { APPLICATION_STATUSES } from '@school/types';
import { applicationTransition } from './application-state.js';

describe('applicationTransition', () => {
  it('follows submitted -> approved -> admitted', () => {
    expect(applicationTransition('submitted', 'approve')).toBe('approved');
    expect(applicationTransition('approved', 'admit')).toBe('admitted');
  });

  it('allows rejecting and withdrawing before admission', () => {
    expect(applicationTransition('submitted', 'reject')).toBe('rejected');
    expect(applicationTransition('submitted', 'withdraw')).toBe('withdrawn');
    expect(applicationTransition('approved', 'withdraw')).toBe('withdrawn');
  });

  it('never admits without approval, or twice', () => {
    for (const status of APPLICATION_STATUSES) {
      if (status === 'approved') continue;
      expect(applicationTransition(status, 'admit')).toBeNull();
    }
  });

  it('freezes the details once a decision is made', () => {
    expect(applicationTransition('submitted', 'edit')).toBe('submitted');
    for (const status of [
      'approved',
      'rejected',
      'admitted',
      'withdrawn',
    ] as const) {
      expect(applicationTransition(status, 'edit')).toBeNull();
      expect(applicationTransition(status, 'approve')).toBeNull();
    }
  });
});

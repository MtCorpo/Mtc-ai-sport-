/**
 * MK AI SPORT — Firestore Security Rules Verification Spec (Dirty Dozen TDD)
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when emulator is available.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TEST_CASES: DirtyDozenCase[] = [
  { id: 1, name: 'Cross-user profile read', targetPath: 'users/userB', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Self-privilege escalation on create', targetPath: 'users/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Shadow field injection on update', targetPath: 'users/userA', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user workout write', targetPath: 'users/userB/workouts/w1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Identity spoofing in workout', targetPath: 'users/userA/workouts/w1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Invalid document ID poisoning', targetPath: 'users/userA/pantryItems/bad$id', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unverified email write attempt', targetPath: 'users/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Client timestamp forgery', targetPath: 'users/userA/workouts/w1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Terminal SOS alert reopen attempt', targetPath: 'sosAlerts/alert1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Non-admin systemConfig write', targetPath: 'systemConfig/modules', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Non-admin errorLogs scraping', targetPath: 'errorLogs', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Blanket user list scraping', targetPath: 'users', operation: 'list', expected: 'PERMISSION_DENIED' },
];

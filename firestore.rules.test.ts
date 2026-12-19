/**
 * Firestore Security Rules Test Suite verifying that all "Dirty Dozen"
 * adversarial payloads return PERMISSION_DENIED.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TEST_CASES: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Write',
    path: '/users/user_1',
    auth: null,
    payload: { ownerId: 'user_1', customTotalCapitalRs: 100000 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Spoof',
    path: '/users/user_1',
    auth: { uid: 'user_1', email_verified: false },
    payload: { ownerId: 'user_1', customTotalCapitalRs: 100000 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-Tenant Identity Spoofing',
    path: '/users/user_2/accounts/acc_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'acc_1',
      ownerId: 'user_2',
      nickname: 'Yash',
      broker: 'Zerodha',
      upiId: 'yash@okhdfcbank',
      createdAt: '2026-12-08',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Payload Owner Mismatch',
    path: '/users/user_1/accounts/acc_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'acc_1',
      ownerId: 'user_2',
      nickname: 'Yash',
      broker: 'Zerodha',
      upiId: 'yash@okhdfcbank',
      createdAt: '2026-12-08',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned Subcollection Write Without Parent User Doc',
    path: '/users/user_no_parent/upiMaster/upi_1',
    auth: { uid: 'user_no_parent', email_verified: true },
    payload: {
      id: 'upi_1',
      ownerId: 'user_no_parent',
      upiId: 'yash@okhdfcbank',
      bankName: 'HDFC',
      totalCapitalLimitRs: 150000,
      createdAt: '2026-12-08',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection',
    path: '/users/user_1/accounts/acc_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'acc_1',
      ownerId: 'user_1',
      nickname: 'Yash',
      broker: 'Zerodha',
      upiId: 'yash@okhdfcbank',
      createdAt: '2026-12-08',
      isAdmin: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning Attack',
    path: '/users/user_1/accounts/invalid$id!',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'invalid$id!',
      ownerId: 'user_1',
      nickname: 'Yash',
      broker: 'Zerodha',
      upiId: 'yash@okhdfcbank',
      createdAt: '2026-12-08',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'String Overflow (Denial of Wallet)',
    path: '/users/user_1/accounts/acc_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'acc_1',
      ownerId: 'user_1',
      nickname: 'A'.repeat(500),
      broker: 'Zerodha',
      upiId: 'yash@okhdfcbank',
      createdAt: '2026-12-08',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable Field Mutation',
    path: '/users/user_1/upiMaster/upi_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'upi_1',
      ownerId: 'user_1',
      upiId: 'yash@okhdfcbank',
      bankName: 'HDFC',
      totalCapitalLimitRs: 150000,
      createdAt: '2099-01-01',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Invalid Status Enum Value',
    path: '/users/user_1/applications/app_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'app_1',
      ownerId: 'user_1',
      ipoId: 'ig-2381',
      accountId: 'acc_1',
      upiIdUsed: 'yash@okhdfcbank',
      category: 'Retail',
      lotsApplied: 1,
      lotsAllotted: 0,
      status: 'INVALID_STATUS',
      appliedDate: '2026-12-08',
      exitPriceRs: 0,
      remarks: '',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Negative Capital Limit',
    path: '/users/user_1/upiMaster/upi_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      id: 'upi_1',
      ownerId: 'user_1',
      upiId: 'yash@okhdfcbank',
      bankName: 'HDFC',
      totalCapitalLimitRs: -10000,
      createdAt: '2026-12-08',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery on Workspace Root',
    path: '/users/user_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: {
      ownerId: 'user_1',
      customTotalCapitalRs: 250000,
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];

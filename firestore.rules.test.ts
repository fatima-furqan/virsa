/**
 * Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Intended for verification against Firestore Emulator / @firebase/rules-unit-testing.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '01. Unauthenticated Create',
    auth: null,
    entryId: 'test_unauth',
    payload: { title: 'Test', visibility: 'public' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Unverified Email Create',
    auth: { uid: 'user_1', token: { email_verified: false } },
    entryId: 'test_unverified',
    payload: { title: 'Test', authorUid: 'user_1', visibility: 'public' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Identity Spoofing Create',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'test_spoof',
    payload: { title: 'Test', authorUid: 'user_2', visibility: 'public' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Shadow Field Injection',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'test_shadow',
    payload: { title: 'Test', authorUid: 'user_1', visibility: 'public', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Invalid Document ID',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'bad$id/inject',
    payload: { title: 'Test', authorUid: 'user_1', visibility: 'public' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Client Timestamp Forgery',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'test_timestamp',
    payload: { title: 'Test', authorUid: 'user_1', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Empty Materials Array',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'test_empty_arr',
    payload: { title: 'Test', authorUid: 'user_1', materialsOrSteps: [] },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Title Length Exhaustion',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'test_long_title',
    payload: { title: 'A'.repeat(161), authorUid: 'user_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Invalid Category Enum',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'test_bad_cat',
    payload: { title: 'Test', category: 'Crypto', authorUid: 'user_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Cross-User Update',
    auth: { uid: 'attacker_uid', token: { email_verified: true } },
    entryId: 'seed_01',
    payload: { title: 'Hijacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Immutable Field Mutation',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'entry_owned',
    payload: { authorUid: 'user_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Non-Public Visibility Write',
    auth: { uid: 'user_1', token: { email_verified: true } },
    entryId: 'test_private',
    payload: { title: 'Test', visibility: 'private', authorUid: 'user_1' },
    expected: 'PERMISSION_DENIED',
  },
];

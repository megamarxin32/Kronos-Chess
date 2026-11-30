// Payload-First Security Test Specification for Kronos Chess Studio
// Verifies that all "Dirty Dozen" adversarial payloads violate rule invariants.

export interface DirtyPayloadCase {
  id: string;
  collectionPath: string;
  operation: 'get' | 'create' | 'update' | 'delete';
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyPayloadCase[] = [
  {
    id: '01_unauthenticated_variant_create',
    collectionPath: '/users/userA/variants/var1',
    operation: 'create',
    authUid: null,
    emailVerified: false,
    payload: { id: 'var1', ownerId: 'userA', title: 'Test', width: 8, height: 8, payload: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '02_unverified_email_profile_write',
    collectionPath: '/users/userA',
    operation: 'create',
    authUid: 'userA',
    emailVerified: false,
    payload: { uid: 'userA', displayName: 'Alice', backupIntervalHours: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '03_identity_spoofing_owner',
    collectionPath: '/users/userA/variants/var1',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: { id: 'var1', ownerId: 'userB', title: 'Spoof', width: 8, height: 8, payload: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '04_cross_user_private_read',
    collectionPath: '/users/userA/backups/bkp1',
    operation: 'get',
    authUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '05_shadow_field_injection',
    collectionPath: '/users/userA',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: { uid: 'userA', displayName: 'Alice', backupIntervalHours: 2, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '06_invalid_doc_id_chars',
    collectionPath: '/users/userA/variants/bad$id',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: { id: 'bad$id', ownerId: 'userA', title: 'Bad', width: 8, height: 8, payload: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '07_oversized_title_string',
    collectionPath: '/publicVariants/pub1',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: {
      id: 'pub1',
      ownerId: 'userA',
      authorName: 'Alice',
      title: 'A'.repeat(120),
      width: 8,
      height: 8,
      payload: {},
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '08_invalid_board_dimensions',
    collectionPath: '/users/userA/variants/var2',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: { id: 'var2', ownerId: 'userA', title: 'Tiny', width: 2, height: 99, payload: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '09_unbounded_backup_array',
    collectionPath: '/users/userA/backups/bkp2',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: {
      backupId: 'bkp2',
      ownerId: 'userA',
      variantCount: 50,
      summary: 'Overflow',
      variantIds: Array.from({ length: 45 }, (_, i) => `v_${i}`),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '10_forged_client_timestamp',
    collectionPath: '/users/userA/backups/bkp3',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: {
      backupId: 'bkp3',
      ownerId: 'userA',
      variantCount: 1,
      summary: 'Forged',
      variantIds: ['v_1'],
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '11_immutable_owner_update',
    collectionPath: '/users/userA/variants/var1',
    operation: 'update',
    authUid: 'userA',
    emailVerified: true,
    payload: { ownerId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '12_delete_other_public_variant',
    collectionPath: '/publicVariants/pub1',
    operation: 'delete',
    authUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
];

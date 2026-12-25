import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccess,
  getPermissionMeta,
  GUEST_MAX_ACTIVE_HABITS,
  GUEST_MAX_WRITTEN_NOTES,
  PERMISSION_CATALOG,
  type PermissionKey,
} from './permissions';

test('guests are restricted from all account-level and cloud-backed permissions', () => {
  const keys = Object.keys(PERMISSION_CATALOG) as PermissionKey[];
  assert.ok(keys.length >= 9);
  for (const key of keys) {
    assert.equal(canAccess('guest', key), false, `guest should not access ${key}`);
    assert.equal(canAccess('member', key), true, `member should access ${key}`);
    const meta = getPermissionMeta(key);
    assert.ok(meta.title.length > 0);
    assert.ok(meta.guestAllowance.length > 0);
  }
  assert.equal(GUEST_MAX_ACTIVE_HABITS, 3);
  assert.equal(GUEST_MAX_WRITTEN_NOTES, 3);
});

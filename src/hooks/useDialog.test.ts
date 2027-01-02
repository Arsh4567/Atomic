import test from 'node:test';
import assert from 'node:assert/strict';
import { lockBodyScroll } from './useDialog';

test('lockBodyScroll unlocks body only after all overlapping owners release', () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const prevDoc = g.document;
  const fakeStyle = { overflow: '' };
  g.document = { body: { style: fakeStyle } };
  try {
    const releaseSidebar = lockBodyScroll();
    assert.equal(fakeStyle.overflow, 'hidden');

    // Modal opens while sidebar is still closing
    const releaseModal = lockBodyScroll();
    assert.equal(fakeStyle.overflow, 'hidden');

    // Sidebar finishes closing first -> modal still holds lock
    releaseSidebar();
    assert.equal(fakeStyle.overflow, 'hidden');

    // Calling release twice is a no-op
    releaseSidebar();
    assert.equal(fakeStyle.overflow, 'hidden');

    // Modal closes -> body scroll is cleanly unlocked
    releaseModal();
    assert.equal(fakeStyle.overflow, '');
  } finally {
    g.document = prevDoc;
  }
});

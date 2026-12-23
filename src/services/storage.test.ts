import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HABITS_CATALOG } from '../data/habitsCatalog';
import { createFreshState } from '../engine/eloEngine';
import { clearUserState, loadUserState, saveUserState } from './storage';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: mockLocalStorage },
  });
  return store;
}

test('split storage omits default catalog from user-state key for tiny daily writes', () => {
  const store = installMemoryLocalStorage();
  clearUserState();

  const state = createFreshState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  state.onboarded = true;
  state.elo = 912;
  saveUserState(state);

  const rawState = store.get('elohabit.state.v1');
  assert.ok(rawState, 'state key must exist');
  const parsed = JSON.parse(rawState);
  assert.equal('catalog' in parsed, false, 'catalog must not be serialized into daily state key');
  assert.equal(parsed.elo, 912);
  assert.equal(store.has('elohabit.catalog.v1'), false, 'default catalog does not bloat catalog key');

  const reloaded = loadUserState('2026-12-23');
  assert.equal(reloaded.elo, 912);
  assert.equal(reloaded.catalog.length, DEFAULT_HABITS_CATALOG.length);
});

test('split storage saves custom imported catalog separately and preserves legacy single-key saves', () => {
  const store = installMemoryLocalStorage();
  clearUserState();

  const legacyState = createFreshState(DEFAULT_HABITS_CATALOG.slice(0, 6), '2026-12-23');
  legacyState.onboarded = true;
  legacyState.elo = 1045;
  // Simulate an older single-key save with embedded catalog
  store.set('elohabit.state.v1', JSON.stringify(legacyState));

  const migrated = loadUserState('2026-12-23');
  assert.equal(migrated.elo, 1045);
  assert.equal(migrated.catalog.length, 6);

  const rawStateAfter = JSON.parse(store.get('elohabit.state.v1')!);
  assert.equal('catalog' in rawStateAfter, false, 'legacy state key should migrate out catalog');
  assert.ok(store.has('elohabit.catalog.v1'), 'custom catalog should be stored in its own key');
});

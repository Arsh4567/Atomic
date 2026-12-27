import test from 'node:test';
import assert from 'node:assert/strict';
import { rewireAudio, type RewireSfx } from './rewireAudio';

test('rewireAudio safely handles headless environments without Web Audio API', () => {
  const sfxList: RewireSfx[] = [
    'portal',
    'chapter',
    'dopamine',
    'flip',
    'synapse',
    'wave',
    'lock',
    'tick',
  ];

  rewireAudio.setEnabled(true);
  assert.equal(rewireAudio.isEnabled(), true);

  for (const sfx of sfxList) {
    assert.doesNotThrow(() => rewireAudio.play(sfx));
  }

  assert.doesNotThrow(() => rewireAudio.startAmbient());
  assert.doesNotThrow(() => rewireAudio.stopAmbient());

  const toggled = rewireAudio.toggleEnabled();
  assert.equal(toggled, false);
  assert.equal(rewireAudio.isEnabled(), false);

  rewireAudio.setEnabled(true);
  assert.equal(rewireAudio.isEnabled(), true);
});

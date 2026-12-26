import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trusted, externalURL, permitted, sanitise, defaults } from '../src/policy';

test('only official top-level pages stay in the web view', () => {
  assert.ok(trusted('https://web.whatsapp.com/send?phone=123'));
  for (const url of [
    'javascript:alert(1)',
    'blob:https://web.whatsapp.com/a',
    'https://web.whatsapp.com@x.test',
    'https://web.whatsapp.com.other.test',
    'https://web.whatsapp.com:8443',
    'http://web.whatsapp.com',
    'garbage',
  ])
    assert.ok(!trusted(url));
  assert.equal(externalURL('https://example.net/foo')?.hostname, 'example.net');
  for (const url of [
    'file:///etc/passwd',
    'data:,X',
    'custom:foobar',
    'https://a:b@example.com',
    'https://web.whatsapp.com',
  ])
    assert.equal(externalURL(url), null);
});
test('preferences have typed defaults and a bounded zoom', () => {
  assert.deepEqual(sanitise({ camera: 'yes', other: true, theme: 'random', zoom: NaN }), defaults);
  assert.equal(sanitise({ startMinimised: true }).startMinimised, true);
  assert.equal(sanitise({ startMinimised: 'yes' }).startMinimised, false);
  assert.equal(sanitise({ accent: 'purple' }).accent, 'purple');
  assert.equal(sanitise({ accent: 'invalid' }).accent, defaults.accent);
  assert.equal(sanitise({ zoom: 9999 }).zoom, 150);
  assert.equal(sanitise({ zoom: 0 }).zoom, 75);
});
test('capture requires permission for every device', () => {
  assert.ok(permitted(defaults, 'media', ['audio', 'video']));
  const disabled = sanitise({ microphone: false, camera: false });
  assert.ok(!permitted(disabled, 'media', ['audio']));
  assert.ok(!permitted(disabled, 'media', ['video']));
  const audio = { ...disabled, microphone: true };
  assert.ok(permitted(audio, 'media', ['audio']));
  assert.ok(!permitted(audio, 'media', ['video', 'audio']));
  assert.ok(!permitted(audio, 'media', []));
  assert.ok(!permitted(audio, 'display-capture'));
  assert.ok(!permitted(audio, 'clipboard-read'));
  assert.ok(permitted(defaults, 'notifications'));
  assert.ok(!permitted({ ...audio, notifications: false }, 'notifications'));
});

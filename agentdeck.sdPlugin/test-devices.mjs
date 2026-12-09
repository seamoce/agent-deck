import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAudioLines } from './devices.mjs';
import config from '../deck.config.mjs';

test('parses distinct devices with the same name by UID', () => {
  const parsed = parseAudioLines('{"name":"PowerConf","type":"input","uid":"usb"}\n{"name":"PowerConf","type":"input","uid":"bt"}\n');
  assert.deepEqual(parsed.map((d) => d.uid), ['usb', 'bt']);
});

test('device profile fits the deck and has a dedicated status screen', () => {
  const deck = config();
  assert.equal(deck.profiles.Devices.length, 15);
  assert.deepEqual(deck.profileScreens.Devices.map((s) => s.kind), ['input', 'output', 'camera']);
  assert.equal(deck.profiles.Default.at(-1).to, 'Devices');
});

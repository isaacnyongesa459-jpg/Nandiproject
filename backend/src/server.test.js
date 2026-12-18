import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMessage } from './server.js';

test('formats a page message with anonymous ID and escaped values', () => {
  const message = formatMessage(1, '12345678-1234-1234-1234-123456789abc', { firstName: 'Ada', lastName: 'Lovelace', nickname: 'A*', age: '', gender: '', country: 'Kenya' });
  assert.match(message, /Page.*1 of 4/);
  assert.match(message, /Anonymous ID/);
  assert.match(message, /A\\\*/);
  assert.doesNotMatch(message, /undefined/);
});

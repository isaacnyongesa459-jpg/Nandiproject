import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCombinedMessage } from './server.js';

const data = {
  1: { firstName: 'Ada', lastName: 'Lovelace', nickname: 'A*', age: '', gender: '', country: 'Kenya' },
  2: { country: 'Kenya', callingCode: '+254', region: '', city: 'Nairobi', postalCode: '', language: 'English', timezone: 'Africa/Nairobi' },
  3: { colour: 'Green', city: 'Nairobi', country: 'Kenya', animal: 'Cat', food: 'Mango', music: 'Jazz', sport: '', hobbies: 'Reading', season: 'Rainy' },
  4: { education: 'University', occupation: 'Engineer', interests: 'Design', technology: 'Laptop', socialActivities: 'Friends', comments: '' }
};

test('formats one combined message for all four pages', () => {
  const message = formatCombinedMessage('12345678-1234-1234-1234-123456789abc', data);
  assert.match(message, /Nandi Project submission/);
  assert.match(message, /Anonymous ID/);
  assert.match(message, /Page 1/);
  assert.match(message, /Page 2/);
  assert.match(message, /Page 3/);
  assert.match(message, /Page 4/);
  assert.match(message, /A\\\*/);
  assert.doesNotMatch(message, /undefined/);
});

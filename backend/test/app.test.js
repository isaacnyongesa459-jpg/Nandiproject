import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { PAGES } from '../src/fields.js';
import { PAGES as FRONTEND_PAGES } from '../../frontend/src/fields.js';

const sentMessages = [];
let server;
let base;

const page1 = {
  firstName: 'Test',
  lastName: 'Respondent',
  nickname: 'Tester',
  age: '25-34',
  gender: '',
  countryOfResidence: 'Kenya',
};
const page2 = {
  country: 'Kenya',
  callingCode: '+254',
  region: 'Nandi',
  city: 'Kapsabet',
  postalCode: '',
  language: 'English',
  timezone: 'Africa/Nairobi',
};
const page3 = {
  favouriteColour: 'Green',
  favouriteCity: 'Nairobi',
  favouriteCountry: 'Kenya',
  favouriteAnimal: 'Dog',
  favouriteFood: 'Ugali',
  favouriteMusic: 'Gospel',
  favouriteSport: 'Football',
  favouriteHobbies: 'Reading',
  favouriteSeason: 'Rainy',
};
const page4 = {
  education: 'Degree',
  occupation: 'Teacher',
  interests: 'Music',
  favouriteTechnology: 'Smartphone',
  socialActivities: 'Church groups',
  comments: 'Hello <b>there</b> & friends',
};

async function post(path, body, headers = {}) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  const app = createApp({
    env: { TELEGRAM_BOT_TOKEN: 'test-token', TELEGRAM_CHAT_ID: '123', FRONTEND_ORIGIN: 'https://example.com' },
    sendTelegram: async (text) => {
      sentMessages.push(text);
      return { delivered: true };
    },
    rateLimitMax: 1000,
  });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('frontend and backend field configs contain every original field', () => {
  const expected = {
    1: ['firstName', 'lastName', 'nickname', 'age', 'gender', 'countryOfResidence'],
    2: ['country', 'callingCode', 'region', 'city', 'postalCode', 'language', 'timezone'],
    3: [
      'favouriteColour', 'favouriteCity', 'favouriteCountry', 'favouriteAnimal',
      'favouriteFood', 'favouriteMusic', 'favouriteSport', 'favouriteHobbies', 'favouriteSeason',
    ],
    4: ['education', 'occupation', 'interests', 'favouriteTechnology', 'socialActivities', 'comments'],
  };
  for (const page of [1, 2, 3, 4]) {
    assert.deepEqual(PAGES[page].fields.map((f) => f.name), expected[page]);
    assert.deepEqual(FRONTEND_PAGES[page - 1].fields.map((f) => f.name), expected[page]);
  }
});

test('health endpoint reports ok without secrets', async () => {
  const response = await fetch(`${base}/health`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, 'ok');
  assert.equal(body.telegramConfigured, true);
  assert.ok(!JSON.stringify(body).includes('test-token'));
});

test('page 1 requires consent and required fields', async () => {
  const noConsent = await post('/api/respondents/page/1', { data: page1 });
  assert.equal(noConsent.status, 400);
  const missing = await post('/api/respondents/page/1', {
    consent: true,
    data: { ...page1, firstName: '  ' },
  });
  assert.equal(missing.status, 400);
  assert.ok(missing.body.issues.some((issue) => issue.field === 'firstName'));
});

test('full flow: immediate Telegram per page, association, repeated page 4', async () => {
  sentMessages.length = 0;

  const first = await post('/api/respondents/page/1', { consent: true, data: page1 });
  assert.equal(first.status, 200);
  assert.match(first.body.respondentId, /^NP-[A-Z2-9]{8}$/);
  assert.equal(first.body.telegramDelivered, true);
  const id = first.body.respondentId;
  assert.equal(sentMessages.length, 1);
  assert.match(sentMessages[0], /NANDI PROJECT — NEW SUBMISSION/);
  assert.ok(sentMessages[0].includes(id));
  assert.ok(sentMessages[0].includes('Page:</b> 1 of 4'));
  assert.ok(sentMessages[0].includes('Nickname:</b> Tester'));
  assert.ok(sentMessages[0].includes('Status:</b> Page 1 received.'));

  const second = await post(`/api/respondents/${id}/page/2`, { data: page2 });
  assert.equal(second.status, 200);
  assert.equal(second.body.respondentId, id);
  assert.equal(sentMessages.length, 2);
  assert.ok(sentMessages[1].includes('Page:</b> 2 of 4'));
  assert.ok(sentMessages[1].includes('Kapsabet'));

  const third = await post(`/api/respondents/${id}/page/3`, { data: page3 });
  assert.equal(third.status, 200);
  assert.equal(sentMessages.length, 3);
  assert.ok(sentMessages[2].includes('Favourite animal or pet:</b> Dog'));

  const fourth = await post(`/api/respondents/${id}/page/4`, { data: page4 });
  assert.equal(fourth.status, 200);
  assert.match(fourth.body.eventId, /^EV-[A-Z2-9]{8}$/);
  assert.equal(fourth.body.submissionCount, 1);
  assert.equal(sentMessages.length, 4);
  const complete = sentMessages[3];
  assert.match(complete, /COMPLETE SUBMISSION/);
  assert.ok(complete.includes(id));
  assert.ok(complete.includes(fourth.body.eventId));
  // Complete message carries every page's answers.
  for (const value of ['Tester', 'Kapsabet', 'Ugali', 'Teacher']) {
    assert.ok(complete.includes(value), `complete message should include ${value}`);
  }
  // HTML in user input is escaped.
  assert.ok(complete.includes('Hello &lt;b&gt;there&lt;/b&gt; &amp; friends'));

  // Intentional repeat of Page 4: new event, new Telegram message, kept count.
  const repeat = await post(`/api/respondents/${id}/page/4`, {
    data: { ...page4, comments: 'Second submission' },
  });
  assert.equal(repeat.status, 200);
  assert.notEqual(repeat.body.eventId, fourth.body.eventId);
  assert.equal(repeat.body.submissionCount, 2);
  assert.equal(sentMessages.length, 5);
  assert.ok(sentMessages[4].includes('Second submission'));
  assert.ok(sentMessages[4].includes('Page 4 submission #:</b> 2'));
});

test('idempotency: duplicate key replays without a second Telegram message', async () => {
  const first = await post('/api/respondents/page/1', { consent: true, data: page1 });
  const id = first.body.respondentId;
  const before = sentMessages.length;
  const headers = { 'Idempotency-Key': 'test-key-123' };
  const a = await post(`/api/respondents/${id}/page/2`, { data: page2 }, headers);
  const b = await post(`/api/respondents/${id}/page/2`, { data: page2 }, headers);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(b.body.idempotentReplay, true);
  assert.equal(sentMessages.length, before + 1);
});

test('unknown respondent and out-of-order pages are rejected clearly', async () => {
  const unknown = await post('/api/respondents/NP-XXXXXXXX/page/2', { data: page2 });
  assert.equal(unknown.status, 404);
  assert.match(unknown.body.error, /start again from Page 1/);

  const first = await post('/api/respondents/page/1', { consent: true, data: page1 });
  const skipped = await post(`/api/respondents/${first.body.respondentId}/page/3`, { data: page3 });
  assert.equal(skipped.status, 409);
});

test('resubmitting pages 1-3 updates and notifies as updated', async () => {
  const first = await post('/api/respondents/page/1', { consent: true, data: page1 });
  const id = first.body.respondentId;
  const before = sentMessages.length;
  const updated = await post(`/api/respondents/${id}/page/1`, {
    data: { ...page1, nickname: 'NewNick' },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.status, 'updated');
  assert.equal(sentMessages.length, before + 1);
  assert.ok(sentMessages.at(-1).includes('Page 1 updated.'));
  assert.ok(sentMessages.at(-1).includes('NewNick'));
});

test('telegram failure is reported honestly, data still accepted', async () => {
  const failingApp = createApp({
    env: {},
    sendTelegram: async () => ({ delivered: false, reason: 'not_configured' }),
    rateLimitMax: 1000,
  });
  const failingServer = await new Promise((resolve) => {
    const s = failingApp.listen(0, () => resolve(s));
  });
  try {
    const failingBase = `http://127.0.0.1:${failingServer.address().port}`;
    const response = await fetch(`${failingBase}/api/respondents/page/1`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ consent: true, data: page1 }),
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.telegramDelivered, false);
    assert.match(body.message, /could not be delivered/);
    const health = await (await fetch(`${failingBase}/health`)).json();
    assert.equal(health.telegramConfigured, false);
  } finally {
    failingServer.close();
  }
});

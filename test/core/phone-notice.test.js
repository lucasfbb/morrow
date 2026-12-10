'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { newTopic, validTopic, cleanUrl, messages, request } = require('../../src/core/phone-notice.js');

const change = n => ({ key: `A-${n}`, title: 'Refund for ACME', from: 'Doing', to: 'Done', url: 'https://acme.atlassian.net/browse/A-' + n });
const many = n => `${n} issues changed status`;

test('a topic is long, random and checked', () => {
  const topic = newTopic(Uint8Array.from({ length: 24 }, (_, i) => i * 11));
  assert.ok(validTopic(topic));
  assert.ok(!validTopic('morrow-abc'));
  assert.ok(!validTopic('alerts'));
});

test('without details nothing about the client leaves', () => {
  const [m] = messages({ where: 'ACME', changes: [change(1)] }, { details: false, many });
  assert.deepEqual(m, { title: 'A-1: Done', body: '', url: '', tag: 'morrow-A-1' });
  assert.ok(!JSON.stringify(messages({ where: 'ACME', changes: [1, 2, 3, 4].map(change) }, { details: false, many })).includes('ACME'));
});

test('with details, and many changes in one message', () => {
  const [m] = messages({ where: 'ACME', changes: [change(1)] }, { details: true, many });
  assert.equal(m.title, 'ACME · A-1: Done');
  assert.equal(m.url, 'https://acme.atlassian.net/browse/A-1');
  assert.equal(messages({ where: 'ACME', changes: [1, 2, 3, 4].map(change) }, { details: true, many }).length, 1);
});

test('plain http only inside the house or a VPN', () => {
  for (const ok of ['https://example.com/x', 'http://192.168.0.243:8790/api/aviso', 'http://homelab:8790', 'http://100.100.1.2/a', 'http://pc.tail1.ts.net/a']) assert.ok(cleanUrl(ok), ok);
  for (const no of ['http://example.com', 'ftp://192.168.0.1', 'https://user:pw@example.com', 'http://8.8.8.8', 'nada']) assert.equal(cleanUrl(no), null, no);
});

test('the request of each channel', () => {
  const msg = { title: 'A-1: Done', body: '', url: '', tag: 't' };
  assert.equal(request({ channel: 'off' }, '', msg), null);
  const topic = 'morrow-' + 'a'.repeat(24);
  const n = request({ channel: 'ntfy', topic }, 'secret', msg);
  assert.equal(n.url, 'https://ntfy.sh');
  assert.ok(!n.options.headers.authorization, 'the key of the own address never goes to ntfy');
  assert.deepEqual(JSON.parse(n.options.body), { topic, title: 'A-1: Done', message: 'Morrow' });
  const own = request({ channel: 'url', url: 'http://192.168.0.2/a' }, 'secret', msg);
  assert.equal(own.options.headers.authorization, 'Bearer secret');
});

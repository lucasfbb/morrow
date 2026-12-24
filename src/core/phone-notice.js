'use strict';
// The same status notice, sent to the phone: through ntfy.sh (an app anyone can install) or to an
// address of the person's own. Pure: builds the request, does not send it.

const { OLD } = require('./old-name');

const NTFY = 'https://ntfy.sh';

// long and random: on ntfy.sh whoever knows the topic reads it
function newTopic(bytes) {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return 'sunup-' + [...bytes].map(b => abc[b % abc.length]).join('');
}
// a topic made with the old name stays: the phone is subscribed to it
const validTopic = s => new RegExp(`^(sunup|${OLD.topic})-[a-z0-9]{16,64}$`).test(String(s || ''));

// this computer, the home network or a VPN: the only places where plain http is accepted
function isLocalHost(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h === '::1' || /\.(local|lan|ts\.net|home\.arpa)$/.test(h)) return true;
  const ip = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (ip) {
    const a = +ip[1], b = +ip[2];
    return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127);
  }
  return !h.includes('.') && !h.includes(':');
}

// the address as it will be called, or null
function cleanUrl(text) {
  let u;
  try { u = new URL(String(text || '').trim()); } catch { return null; }
  if (u.username || u.password) return null;
  if (u.protocol === 'https:' || (u.protocol === 'http:' && isLocalHost(u.hostname))) return u.href;
  return null;
}

// what goes to the phone, from the changes of one account. Without details only the key and the new
// status leave the computer: no client, no title, no link (a Jira link carries the company's name).
function messages({ where, changes }, { details, many }) {
  if (changes.length > 3) {
    return [{
      title: details ? `${where} · ${many(changes.length)}` : many(changes.length),
      body: changes.slice(0, 4).map(c => `${c.key}: ${c.to}`).join('\n'),
      url: '', tag: 'sunup-status',
    }];
  }
  return changes.map(c => ({
    title: details ? `${where} · ${c.key}: ${c.to}` : `${c.key}: ${c.to}`,
    body: details ? c.title : '',
    url: details ? c.url : '',
    tag: `sunup-${c.key}`,
  }));
}

// the request for a message, or null when the channel is off or not set up
function request(settings, key, msg) {
  const post = (url, headers, body) => ({ url, options: { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) } });
  if (settings.channel === 'ntfy') {
    if (!validTopic(settings.topic)) return null;
    return post(NTFY, {}, { topic: settings.topic, title: msg.title, message: msg.body || 'Sunup', ...(msg.url ? { click: msg.url } : {}) });
  }
  if (settings.channel === 'url') {
    const url = cleanUrl(settings.url);
    if (!url) return null;
    return post(url, key ? { authorization: `Bearer ${key}` } : {}, { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag });
  }
  return null;
}

module.exports = { newTopic, validTopic, cleanUrl, messages, request };

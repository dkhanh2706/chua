const { test } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { createTemple } = require('../server');

const event = (socket, name) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => { socket.off(name, handler); reject(new Error(`Timed out: ${name}`)); }, 3000);
  const handler = data => { clearTimeout(timeout); resolve(data); };
  socket.once(name, handler);
});

async function fixture(t, options = {}) {
  const temple = createTemple(options);
  await new Promise(resolve => temple.server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${temple.server.address().port}`;
  const clients = [];
  t.after(async () => {
    clients.forEach(s => s.disconnect());
    await new Promise(resolve => temple.io.close(resolve));
  });
  async function client() {
    const s = io(url, { transports: ['websocket'], forceNew: true });
    clients.push(s);
    await event(s, 'connect');
    return s;
  }
  return { ...temple, url, client };
}

test('admin page is served at /admin with noindex header', async t => {
  const f = await fixture(t);
  const res = await fetch(`${f.url}/admin`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex');
  const html = await res.text();
  assert.match(html, /Quản trị/);
});

test('admin auth rejects wrong codes and streams live players and visit history for adminhdk', async t => {
  let clock = 1000000;
  const f = await fixture(t, { now: () => clock });
  const admin = await f.client();

  // Reject wrong code
  const err = event(admin, 'admin-error');
  admin.emit('admin-auth', { code: 'wrong' });
  assert.equal(await err, 'bad-code');

  // Accept default code adminhdk
  let statePromise = event(admin, 'admin-state');
  admin.emit('admin-auth', { code: 'adminhdk' });
  let state = await statePromise;
  assert.deepEqual(state.online, []);
  assert.deepEqual(state.history, []);
  assert.equal(state.startedAt, 1000000);

  // Player 1 joins
  clock += 5000;
  const p1 = await f.client();
  statePromise = event(admin, 'admin-state');
  p1.emit('join', { name: 'Minh', character: 0 });
  state = await statePromise;
  assert.equal(state.online.length, 1);
  assert.equal(state.online[0].name, 'Minh');
  assert.equal(state.online[0].joinedAt, 1005000);
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].name, 'Minh');
  assert.equal(state.history[0].leftAt, null);

  // Player 2 joins
  clock += 3000;
  const p2 = await f.client();
  statePromise = event(admin, 'admin-state');
  p2.emit('join', { name: 'Lan', character: 1 });
  state = await statePromise;
  assert.equal(state.online.length, 2);
  assert.deepEqual(state.online.map(p => p.name), ['Minh', 'Lan']);
  // History is newest-first
  assert.deepEqual(state.history.map(h => h.name), ['Lan', 'Minh']);

  // Player 1 disconnects -> removed from online, leftAt recorded in history
  clock += 10000;
  statePromise = event(admin, 'admin-state');
  p1.disconnect();
  state = await statePromise;
  assert.equal(state.online.length, 1);
  assert.equal(state.online[0].name, 'Lan');
  const minhVisit = state.history.find(h => h.name === 'Minh');
  assert.equal(minhVisit.leftAt, 1018000);

  // Player 2 disconnects -> online empty, history still kept
  clock += 4000;
  statePromise = event(admin, 'admin-state');
  p2.disconnect();
  state = await statePromise;
  assert.equal(state.online.length, 0);
  assert.equal(state.history.length, 2);
  assert.equal(state.history[0].name, 'Lan');
  assert.equal(state.history[0].leftAt, 1022000);
});

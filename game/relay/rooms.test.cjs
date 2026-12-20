'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { WebSocket } = require('ws');
const { createRelay } = require('./server.cjs');
async function setup(t) {
  const srv = createRelay();
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  const addr = '127.0.0.1:' + srv.address().port;
  t.after(() => srv.close());
  async function connect() {
    const s = new WebSocket('ws://' + addr + '/v1', { origin: 'null' });
    s.on('error', () => {});
    t.after(() => s.terminate());
    await once(s, 'open');
    return s;
  }
  return { addr, connect };
}
const message = async (s) => JSON.parse((await once(s, 'message'))[0].toString());
async function send(s, body) {
  const next = message(s);
  s.send(JSON.stringify(body));
  return next;
}
test('two seats per room, single-use codes and clean peer disconnect', async (t) => {
  const { addr, connect } = await setup(t);
  const health = await fetch('http://' + addr + '/health');
  assert.equal(await health.text(), 'ok\n');
  const [a, b, c] = await Promise.all([connect(), connect(), connect()]);
  const { code } = await send(a, { t: 'host' });
  assert.match(code, /^[A-Z2-9]{6}$/);
  const wait = message(a);
  assert.equal((await send(b, { t: 'join', code })).t, 'paired');
  assert.equal((await wait).t, 'paired');
  assert.equal((await send(c, { t: 'join', code })).t, 'error');
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    const m = { t: 'input', id: 44, n: 3 };
    const received = message(to);
    from.send(JSON.stringify(m));
    assert.deepEqual(await received, m);
  }
  const closed = once(b, 'close');
  a.close();
  assert.equal((await closed)[0], 4001);
});
test('no invalid room, bad traffic or incompatible origins', async (t) => {
  const { addr, connect } = await setup(t);
  for (const body of [{ t: 'join', code: '123456' }, { t: 'input' }, null]) {
    const s = await connect();
    assert.equal((await send(s, body)).t, 'error');
  }
  const other = new WebSocket('ws://' + addr + '/v1', { origin: 'https://unrelated.example' });
  assert.match((await once(other, 'error'))[0].message, /403|401/);
});

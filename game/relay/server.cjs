'use strict';

// A private match lasts for one pair of sockets. Nothing about a player,
// their game or an invitation is persisted after the room closes.
const { createServer } = require('node:http');
const { randomInt } = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const waitingMs = 10 * 60 * 1000;
const allowed = new Set(['hello', 'ready', 'input', 'ping', 'pong', 'leave']);
function createRelay({ maxClients = 256 } = {}) {
  const rooms = new Map();
  const server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end('ok\n');
    } else res.writeHead(404).end();
  });
  const sockets = new WebSocketServer({
    server,
    path: '/v1',
    maxPayload: 1024,
    perMessageDeflate: false,
    verifyClient: ({ origin }) =>
      !origin ||
      origin === 'null' ||
      origin === 'file://' ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin),
  });
  function send(ws, obj) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  }
  function reject(ws, reason) {
    send(ws, { t: 'error', reason });
    ws.close(4000, reason);
  }
  sockets.on('connection', (ws) => {
    ws.on('error', () => ws.terminate());
    if (sockets.clients.size > maxClients) return reject(ws, 'Server full');
    ws.started = Date.now();
    ws.tokens = 180;
    ws.last = ws.started;
    ws.alive = true;
    ws.on('pong', () => {
      ws.alive = true;
    });
    ws.on('close', () => {
      if (rooms.get(ws.code) === ws) rooms.delete(ws.code);
      const peer = ws.peer;
      if (peer) {
        peer.peer = null;
        ws.peer = null;
        if (peer.readyState === WebSocket.OPEN) peer.close(4001, 'Opponent left');
      }
    });
    ws.on('message', (bytes, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      ws.tokens = Math.min(180, ws.tokens + (now - ws.last) * 0.09) - 1;
      ws.last = now;
      if (ws.tokens < 0 || binary) return reject(ws, 'Invalid traffic');
      let m;
      try {
        m = JSON.parse(bytes.toString());
      } catch {
        return reject(ws, 'Invalid data');
      }
      if (!m || typeof m.t !== 'string') return reject(ws, 'Invalid message');
      if (ws.peer) {
        if (!allowed.has(m.t)) return reject(ws, 'Unknown command');
        if (ws.peer.bufferedAmount > 65536) return reject(ws, 'Connection stalled');
        if (ws.peer.readyState === WebSocket.OPEN) ws.peer.send(bytes, { binary: false });
        return;
      }
      if (ws.code) return reject(ws, 'Room is waiting');
      if (m.t === 'host') {
        let key;
        do {
          key = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
        } while (rooms.has(key));
        rooms.set(key, ws);
        ws.code = key;
        send(ws, { t: 'room', code: key });
      } else if (m.t === 'join') {
        const host = rooms.get(m.code);
        if (!host || host.readyState !== WebSocket.OPEN) return reject(ws, 'Room unavailable');
        rooms.delete(m.code);
        host.peer = ws;
        ws.peer = host;
        ws.code = m.code;
        send(ws, { t: 'paired' });
        send(host, { t: 'paired' });
      } else reject(ws, 'Room required');
    });
  });
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const ws of sockets.clients) {
      const limit = ws.peer ? 2 * 60 * 60 * 1000 : ws.code ? waitingMs : 15000;
      if (!ws.alive || ws.readyState !== WebSocket.OPEN) ws.terminate();
      else if (now - ws.started > limit) reject(ws, 'Room expired');
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 15000);
  sweep.unref();
  server.once('close', () => {
    clearInterval(sweep);
    sockets.close();
  });
  return server;
}
module.exports = { createRelay };
if (require.main === module) {
  const port = Number(process.env.PORT || 8765);
  createRelay().listen(port, process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1'), () =>
    console.log('Room relay listening on port ' + port),
  );
}

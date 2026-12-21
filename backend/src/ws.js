import { WebSocketServer } from 'ws';
import { verifyToken } from './auth.js';

const wss = new WebSocketServer({ noServer: true });

/** Admin-only live channel: /ws?token=<jwt>. */
export function attachWs(server) {
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/ws') return socket.destroy();
    const user = verifyToken(url.searchParams.get('token') || '');
    if (!user || user.role !== 'admin') {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.isAlive = true;
      ws.on('pong', () => (ws.isAlive = true));
      ws.on('error', () => {});
      ws.send(JSON.stringify({ type: 'hello' }));
    });
  });

  // Drop clients that stopped answering pings.
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000).unref();
}

export function broadcast(type, data) {
  const msg = JSON.stringify({ type, data });
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send(msg);
}

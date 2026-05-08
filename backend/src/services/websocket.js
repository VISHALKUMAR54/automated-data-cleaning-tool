const { WebSocketServer } = require('ws');

/** Map of sessionId → Set<WebSocket> */
const clients = new Map();

function initWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    // Expect the frontend to send { type: 'register', sessionId } as the first message
    ws.once('message', (raw) => {
      try {
        const { type, sessionId } = JSON.parse(raw);
        if (type !== 'register' || !sessionId) {
          ws.close(4000, 'First message must register a sessionId');
          return;
        }

        if (!clients.has(sessionId)) clients.set(sessionId, new Set());
        clients.get(sessionId).add(ws);

        ws.on('close', () => {
          clients.get(sessionId)?.delete(ws);
          if (clients.get(sessionId)?.size === 0) clients.delete(sessionId);
        });

        ws.send(JSON.stringify({ type: 'registered', sessionId }));
        console.log(`🔌  WS registered for session ${sessionId}`);
      } catch {
        ws.close(4001, 'Invalid register payload');
      }
    });
  });

  console.log('✅  WebSocket server ready');
}

/**
 * Broadcast a message to all WS clients for a session.
 * @param {string} sessionId
 * @param {{ type: string, [key: string]: any }} payload
 */
function broadcast(sessionId, payload) {
  const set = clients.get(sessionId);
  if (!set || set.size === 0) return;
  const msg = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === 1 /* OPEN */) ws.send(msg);
  }
}

module.exports = { initWebSocket, broadcast };

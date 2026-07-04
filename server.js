import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT ?? 8080);

const wss = new WebSocketServer({ port: PORT });

wss.on('listening', () => {
  console.log(`[ws] WebSocket server listening on ws://localhost:${PORT}`);
});

wss.on('connection', (socket, request) => {
  const ip = request.socket.remoteAddress;
  console.log(`[ws] client connected (ip=${ip})`);

  // Heartbeat: mark alive, respond to pings
  socket.isAlive = true;
  socket.on('pong', () => {
    socket.isAlive = true;
  });

  socket.on('message', (data, isBinary) => {
    const message = isBinary ? data : data.toString('utf8');
    console.log('[ws] message:', message);

    // Echo back what we received
    socket.send(data, { binary: isBinary });
  });

  socket.on('close', (code, reason) => {
    const msg = reason?.toString?.('utf8') ?? '';
    console.log(`[ws] client disconnected (code=${code}${msg ? ` reason=${msg}` : ''})`);
  });

  socket.on('error', (err) => {
    console.error('[ws] socket error:', err);
  });

  // Optional: greet the client
  socket.send('connected');
});

wss.on('error', (err) => {
  console.error('[ws] server error:', err);
});

// Simple heartbeat interval to terminate dead connections
const interval = setInterval(() => {
  for (const socket of wss.clients) {
    if (socket.isAlive === false) {
      socket.terminate();
      continue;
    }

    socket.isAlive = false;
    socket.ping();
  }
}, 30_000);

wss.on('close', () => clearInterval(interval));

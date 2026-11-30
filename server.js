const express = require('express');
const path = require('path');
const http = require('http');
const { randomUUID } = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/multiplayer' });
const players = new Map();
const allowedCharacters = new Set(['blondini', 'stinklo', 'teo']);

function broadcast(message, except = null) {
  const payload = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client !== except && client.readyState === WebSocket.OPEN) client.send(payload);
  }
}

wss.on('connection', (socket) => {
  const id = randomUUID();
  socket.playerId = id;
  socket.send(JSON.stringify({ type: 'welcome', id, players: [...players.values()] }));

  socket.on('message', (raw) => {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }

    if (message.type === 'join') {
      const character = allowedCharacters.has(message.character) ? message.character : 'blondini';
      const player = {
        id,
        name: String(message.name || 'Player').replace(/[<>]/g, '').slice(0, 16) || 'Player',
        character,
        x: [-1.35, 0, 1.35, 0][players.size % 4],
        y: 0,
        z: 8.5 + Math.floor(players.size / 4) * 1.1,
        yaw: 0, pitch: 0, hp: 100
      };
      players.set(id, player);
      broadcast({ type: 'player-joined', player }, socket);
      socket.send(JSON.stringify({ type: 'joined', id, player }));
      return;
    }

    if (message.type === 'state' && players.has(id)) {
      const player = players.get(id);
      for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'hp']) {
        const value = Number(message[key]);
        if (Number.isFinite(value)) player[key] = Math.max(key === 'hp' ? 0 : -500, Math.min(key === 'hp' ? 100 : 500, value));
      }
      if (allowedCharacters.has(message.character)) player.character = message.character;
      broadcast({ type: 'player-state', player }, socket);
      return;
    }

    if (message.type === 'action' && players.has(id)) {
      const player = players.get(id);
      const action = String(message.action || '').slice(0, 24);
      if (!['heal', 'stinklo-blast', 'teo-slam', 'breath'].includes(action)) return;
      broadcast({
        type: 'player-action',
        action,
        player: { id, name: player.name, character: player.character, x: player.x, y: player.y, z: player.z, yaw: player.yaw }
      });
    }
  });

  socket.on('close', () => {
    if (players.delete(id)) broadcast({ type: 'player-left', id });
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

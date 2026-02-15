const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const wins = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];

const rooms = new Map();

function createRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  do {
    code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function send(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room, payload) {
  room.players.forEach((p) => send(p.ws, payload));
}

function getWinner(board) {
  for (const [a, b, c] of wins) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return 0;
}

function startRound(room) {
  room.board = Array(9).fill(0);
  room.gameOver = false;
  room.winner = 0;
  room.draw = false;
  room.currentTurn = room.nextStarter;
  room.nextStarter = room.nextStarter === 1 ? 2 : 1;
}

function roomState(room) {
  return {
    type: 'state',
    board: room.board,
    currentTurn: room.currentTurn,
    gameOver: room.gameOver,
    winner: room.winner,
    draw: room.draw,
    names: room.names,
    scores: room.scores
  };
}

function ensurePlayer(ws) {
  if (!ws.roomCode || !rooms.has(ws.roomCode)) {
    send(ws, { type: 'error', message: 'You are not in a room.' });
    return null;
  }
  return rooms.get(ws.roomCode);
}

function removeFromRoom(ws, { notifyPeer = true } = {}) {
  const code = ws.roomCode;
  if (!code || !rooms.has(code)) {
    ws.roomCode = '';
    ws.slot = 0;
    return;
  }

  const room = rooms.get(code);
  room.players = room.players.filter((p) => p.ws !== ws);
  ws.roomCode = '';
  ws.slot = 0;

  if (room.players.length === 0) {
    rooms.delete(code);
    return;
  }

  if (notifyPeer) {
    broadcast(room, { type: 'room_closed' });
  }
  room.players.forEach((p) => {
    p.ws.roomCode = '';
    p.ws.slot = 0;
  });
  rooms.delete(code);
}

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (reqPath === '/') {
    reqPath = '/index.html';
  }

  const filePath = path.join(ROOT, decodeURIComponent(reqPath));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  ws.roomCode = '';
  ws.slot = 0;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      send(ws, { type: 'error', message: 'Invalid message format.' });
      return;
    }

    if (msg.type === 'create_room') {
      if (ws.roomCode) {
        removeFromRoom(ws, { notifyPeer: false });
      }

      const code = createRoomCode();
      const room = {
        code,
        players: [{ slot: 1, ws }],
        names: { 1: '', 2: '' },
        scores: { 1: 0, 2: 0 },
        board: Array(9).fill(0),
        currentTurn: 1,
        nextStarter: 1,
        gameOver: false,
        winner: 0,
        draw: false
      };
      rooms.set(code, room);
      ws.roomCode = code;
      ws.slot = 1;
      send(ws, { type: 'room_created', code });
      return;
    }

    if (msg.type === 'join_room') {
      const code = String(msg.code || '').toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        send(ws, { type: 'error', message: 'Room not found.' });
        return;
      }
      if (room.players.length >= 2) {
        send(ws, { type: 'error', message: 'Room already full.' });
        return;
      }

      room.players.push({ slot: 2, ws });
      ws.roomCode = code;
      ws.slot = 2;
      room.names = { 1: '', 2: '' };
      room.scores = { 1: 0, 2: 0 };
      startRound(room);
      room.players.forEach((p) => {
        send(p.ws, { type: 'room_ready', code, player: p.slot });
      });
      return;
    }

    if (msg.type === 'leave_room') {
      removeFromRoom(ws, { notifyPeer: true });
      return;
    }

    if (msg.type === 'set_name') {
      const room = ensurePlayer(ws);
      if (!room) {
        return;
      }

      const cleaned = String(msg.name || '').trim().slice(0, 12);
      if (!cleaned) {
        send(ws, { type: 'error', message: 'Name cannot be empty.' });
        return;
      }

      room.names[ws.slot] = cleaned;
      if (room.names[1] && room.names[2]) {
        broadcast(room, {
          type: 'match_start',
          board: room.board,
          currentTurn: room.currentTurn,
          gameOver: room.gameOver,
          names: room.names,
          scores: room.scores
        });
      } else {
        send(ws, { type: 'name_wait' });
      }
      return;
    }

    if (msg.type === 'make_move') {
      const room = ensurePlayer(ws);
      if (!room) {
        return;
      }
      if (!(room.names[1] && room.names[2])) {
        send(ws, { type: 'error', message: 'Both names must be set first.' });
        return;
      }
      if (room.gameOver) {
        return;
      }
      if (room.currentTurn !== ws.slot) {
        return;
      }

      const index = Number(msg.index);
      if (!Number.isInteger(index) || index < 0 || index > 8 || room.board[index] !== 0) {
        return;
      }

      room.board[index] = ws.slot;
      const winner = getWinner(room.board);
      if (winner) {
        room.gameOver = true;
        room.winner = winner;
        room.draw = false;
        room.scores[winner] += 1;
      } else if (room.board.every(Boolean)) {
        room.gameOver = true;
        room.winner = 0;
        room.draw = true;
      } else {
        room.currentTurn = room.currentTurn === 1 ? 2 : 1;
      }

      broadcast(room, roomState(room));
      return;
    }

    if (msg.type === 'new_round') {
      const room = ensurePlayer(ws);
      if (!room) {
        return;
      }
      if (!room.gameOver) {
        return;
      }
      startRound(room);
      broadcast(room, roomState(room));
    }
  });

  ws.on('close', () => {
    removeFromRoom(ws, { notifyPeer: true });
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

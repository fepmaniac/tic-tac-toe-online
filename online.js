const tokens = { 1: 'O', 2: 'X' };

const serverScreen = document.getElementById('server-screen');
const gameScreen = document.getElementById('game-screen');
const createServerBtn = document.getElementById('create-server-btn');
const joinServerBtn = document.getElementById('join-server-btn');
const joinWrap = document.getElementById('join-wrap');
const joinCodeInput = document.getElementById('join-code-input');
const joinEnterBtn = document.getElementById('join-enter-btn');
const backToMenuBtn = document.getElementById('back-to-menu-btn');
const leaveRoomBtn = document.getElementById('leave-room-btn');
const newRoundBtn = document.getElementById('new-round-btn');

const createModal = document.getElementById('create-modal');
const serverCodeEl = document.getElementById('server-code');
const copyCodeBtn = document.getElementById('copy-code-btn');
const createBackBtn = document.getElementById('create-back-btn');
const createInfo = document.getElementById('create-info');

const nameModal = document.getElementById('name-modal');
const nameInput = document.getElementById('name-input');
const nameSaveBtn = document.getElementById('name-save-btn');
const nameInfo = document.getElementById('name-info');

const statusEl = document.getElementById('status');
const boardEl = document.getElementById('board');
const cells = Array.from(document.querySelectorAll('.cell'));
const scoreP1NameEl = document.getElementById('score-p1-name');
const scoreP2NameEl = document.getElementById('score-p2-name');
const scoreP1WinsEl = document.getElementById('score-p1-wins');
const scoreP2WinsEl = document.getElementById('score-p2-wins');

let socket;
let roomCode = '';
let player = 0;
let board = Array(9).fill(0);
let currentTurn = 1;
let gameOver = false;
let winner = 0;
let draw = false;
let names = { 1: 'Player 1', 2: 'Player 2' };
let scores = { 1: 0, 2: 0 };
let lastFilledCount = 0;

let audioCtx;
let musicTimer = null;
let musicIndex = 0;
const musicNotes = [261.63, 293.66, 329.63, 293.66, 246.94, 293.66];
let audioArmed = false;

function ensureAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return false;
    }
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return true;
}

function playUiClickSound() {
  if (!ensureAudioContext()) {
    return;
  }
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = 'square';
  oscillator.frequency.value = 310;

  gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.03, audioCtx.currentTime + 0.008);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start();
  oscillator.stop(audioCtx.currentTime + 0.07);
}

function playMoveSound(turn) {
  if (!ensureAudioContext()) {
    return;
  }
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = 'triangle';
  oscillator.frequency.value = turn === 1 ? 530 : 420;

  gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.08, audioCtx.currentTime + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start();
  oscillator.stop(audioCtx.currentTime + 0.15);
}

function playEndSound(isDraw) {
  if (!ensureAudioContext()) {
    return;
  }
  const notes = isDraw ? [523.25, 466.16, 392.0] : [659.25, 830.61, 987.77];
  notes.forEach((frequency, index) => {
    const start = audioCtx.currentTime + index * 0.11;
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;

    gainNode.gain.setValueAtTime(0.001, start);
    gainNode.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start(start);
    oscillator.stop(start + 0.15);
  });
}

function playSoftNote(frequency, duration, baseVolume, type) {
  if (!ensureAudioContext()) {
    return;
  }
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = type;
  oscillator.frequency.value = frequency;

  gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(Math.max(0.001, baseVolume), audioCtx.currentTime + 0.05);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start();
  oscillator.stop(audioCtx.currentTime + duration + 0.02);
}

function startBackgroundMusic() {
  if (!ensureAudioContext()) {
    return;
  }

  if (musicTimer) {
    return;
  }

  playSoftNote(196, 1.1, 0.015, 'sine');

  musicTimer = setInterval(() => {
    const frequency = musicNotes[musicIndex % musicNotes.length];
    playSoftNote(frequency, 0.8, 0.02, 'triangle');
    playSoftNote(frequency / 2, 1.0, 0.007, 'sine');
    musicIndex += 1;
  }, 760);
}

function armAudioOnFirstInteraction() {
  if (audioArmed) {
    return;
  }
  audioArmed = true;

  const startAudio = () => {
    startBackgroundMusic();
    playUiClickSound();
  };

  document.addEventListener('pointerdown', startAudio, { once: true, capture: true });
  document.addEventListener('pointermove', startAudio, { once: true, capture: true });
  document.addEventListener('mousemove', startAudio, { once: true, capture: true });
  document.addEventListener('click', startAudio, { once: true, capture: true });
  document.addEventListener('touchstart', startAudio, { once: true, capture: true });
  document.addEventListener('keydown', startAudio, { once: true, capture: true });
}

function connectSocketListeners(ws) {
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    handleServerMessage(msg);
  });

  ws.addEventListener('close', () => {
    statusEl.textContent = 'Disconnected from server';
  });
}

function connect() {
  if (window.location.protocol === 'file:') {
    return Promise.reject(new Error('Open using http://localhost:3000 (run npm start), not file://.'));
  }

  if (socket && socket.readyState === WebSocket.OPEN) {
    return Promise.resolve(socket);
  }

  if (socket && socket.readyState === WebSocket.CONNECTING) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Connection timeout.')), 5000);
      socket.addEventListener('open', () => {
        clearTimeout(timeout);
        resolve(socket);
      }, { once: true });
      socket.addEventListener('error', () => {
        clearTimeout(timeout);
        reject(new Error('Could not connect to server.'));
      }, { once: true });
    });
  }

  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
  connectSocketListeners(socket);

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Connection timeout.')), 5000);
    socket.addEventListener('open', () => {
      clearTimeout(timeout);
      resolve(socket);
    }, { once: true });
    socket.addEventListener('error', () => {
      clearTimeout(timeout);
      reject(new Error('Could not connect to server. Is npm start running?'));
    }, { once: true });
  });
}

function send(type, payload = {}) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    return;
  }
  socket.send(JSON.stringify({ type, ...payload }));
}

function showServerScreen() {
  serverScreen.classList.remove('hidden');
  gameScreen.classList.add('hidden');
  createModal.classList.add('hidden');
  nameModal.classList.add('hidden');
  joinWrap.classList.add('hidden');
}

function showGameScreen() {
  serverScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
}

function renderBoard() {
  cells.forEach((cell, index) => {
    const value = board[index];
    cell.textContent = value ? tokens[value] : '';
    cell.classList.toggle('player-1', value === 1);
    cell.classList.toggle('player-2', value === 2);
    cell.disabled = gameOver || value !== 0 || currentTurn !== player;
  });

  boardEl.classList.toggle('locked', gameOver || currentTurn !== player);
}

function renderScore() {
  scoreP1NameEl.textContent = names[1];
  scoreP2NameEl.textContent = names[2];
  scoreP1WinsEl.textContent = String(scores[1] ?? 0);
  scoreP2WinsEl.textContent = String(scores[2] ?? 0);
}

function updateStatus(text = '') {
  if (text) {
    statusEl.textContent = text;
    return;
  }

  if (gameOver) {
    return;
  }

  statusEl.textContent = currentTurn === player ? 'Your turn' : `${names[currentTurn]} turn`;
}

function applyGameState(msg) {
  const previousFilled = lastFilledCount;
  const previousGameOver = gameOver;

  board = msg.board.slice();
  currentTurn = msg.currentTurn;
  gameOver = Boolean(msg.gameOver);
  winner = Number(msg.winner || 0);
  draw = Boolean(msg.draw);
  names = msg.names;
  scores = msg.scores;
  lastFilledCount = board.filter(Boolean).length;

  if (lastFilledCount > previousFilled) {
    const playedBy = currentTurn === 1 ? 2 : 1;
    playMoveSound(playedBy);
  }

  if (!previousGameOver && gameOver) {
    playEndSound(draw);
  }

  renderScore();
  renderBoard();

  if (winner) {
    updateStatus(`${names[winner]} wins!`);
  } else if (draw) {
    updateStatus("It's a draw!");
  } else {
    updateStatus();
  }
}

function handleServerMessage(msg) {
  if (msg.type === 'room_created') {
    roomCode = msg.code;
    player = 1;
    serverCodeEl.textContent = msg.code;
    createInfo.textContent = 'Waiting for second player...';
    createModal.classList.remove('hidden');
    return;
  }

  if (msg.type === 'room_ready') {
    roomCode = msg.code;
    player = msg.player;
    createModal.classList.add('hidden');
    showGameScreen();
    nameModal.classList.remove('hidden');
    nameInput.value = '';
    nameInfo.textContent = 'Both players must set a name.';
    nameInput.focus();
    return;
  }

  if (msg.type === 'name_wait') {
    nameInfo.textContent = 'Waiting for other player name...';
    return;
  }

  if (msg.type === 'match_start' || msg.type === 'state') {
    nameModal.classList.add('hidden');
    applyGameState(msg);
    return;
  }

  if (msg.type === 'error') {
    window.alert(msg.message);
    return;
  }

  if (msg.type === 'room_closed') {
    window.alert('The room was closed.');
    leaveRoomLocally();
  }
}

function leaveRoomLocally() {
  roomCode = '';
  player = 0;
  board = Array(9).fill(0);
  currentTurn = 1;
  gameOver = false;
  winner = 0;
  draw = false;
  names = { 1: 'Player 1', 2: 'Player 2' };
  scores = { 1: 0, 2: 0 };
  lastFilledCount = 0;
  renderScore();
  renderBoard();
  showServerScreen();
}

createServerBtn.addEventListener('click', async () => {
  try {
    await connect();
    send('create_room');
  } catch (error) {
    window.alert(error.message);
  }
});

joinServerBtn.addEventListener('click', () => {
  joinWrap.classList.toggle('hidden');
  if (!joinWrap.classList.contains('hidden')) {
    joinCodeInput.focus();
  }
});

joinEnterBtn.addEventListener('click', async () => {
  const code = joinCodeInput.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    window.alert('Type a valid 6-character code with letters/numbers.');
    return;
  }

  try {
    await connect();
    send('join_room', { code });
  } catch (error) {
    window.alert(error.message);
  }
});

joinCodeInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    joinEnterBtn.click();
  }
});

copyCodeBtn.addEventListener('click', async () => {
  const code = serverCodeEl.textContent.trim();
  try {
    await navigator.clipboard.writeText(code);
    createInfo.textContent = 'Code copied. Waiting for second player...';
  } catch {
    createInfo.textContent = 'Clipboard blocked by browser.';
  }
});

createBackBtn.addEventListener('click', () => {
  send('leave_room');
  createModal.classList.add('hidden');
  showServerScreen();
});

nameSaveBtn.addEventListener('click', () => {
  const name = nameInput.value.trim().slice(0, 12);
  if (!name) {
    return;
  }
  send('set_name', { name });
});

nameInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    nameSaveBtn.click();
  }
});

cells.forEach((cell, index) => {
  cell.addEventListener('click', () => {
    if (currentTurn !== player || gameOver || board[index]) {
      return;
    }
    send('make_move', { index });
  });
});

newRoundBtn.addEventListener('click', () => {
  send('new_round');
});

leaveRoomBtn.addEventListener('click', () => {
  send('leave_room');
  leaveRoomLocally();
});

backToMenuBtn.addEventListener('click', () => {
  window.location.href = 'tic tac toe.html';
});

document.querySelectorAll('button').forEach((button) => {
  button.addEventListener('click', () => {
    playUiClickSound();
    startBackgroundMusic();
  });
});

renderScore();
renderBoard();
showServerScreen();
armAudioOnFirstInteraction();
startBackgroundMusic();

window.addEventListener('pageshow', () => {
  startBackgroundMusic();
});

window.addEventListener('focus', () => {
  startBackgroundMusic();
});

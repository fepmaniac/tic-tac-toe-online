const cells = Array.from(document.querySelectorAll('.cell'));
const statusEl = document.getElementById('status');
const resetBtn = document.getElementById('reset');
const boardEl = document.getElementById('board');
const winLineEl = document.getElementById('win-line');
const scoreP1NameEl = document.getElementById('score-p1-name');
const scoreP2NameEl = document.getElementById('score-p2-name');
const scoreP1WinsEl = document.getElementById('score-p1-wins');
const scoreP2WinsEl = document.getElementById('score-p2-wins');

const menuScreen = document.getElementById('menu-screen');
const gameScreen = document.getElementById('game-screen');
const configScreen = document.getElementById('config-screen');
const creditsScreen = document.getElementById('credits-screen');

const playBtn = document.getElementById('play-btn');
const playOnlineBtn = document.getElementById('play-online-btn');
const menuBtn = document.getElementById('menu-btn');
const configBtn = document.getElementById('config-btn');
const creditsBtn = document.getElementById('credits-btn');
const exitBtn = document.getElementById('exit-btn');
const exitModal = document.getElementById('exit-modal');
const exitYesBtn = document.getElementById('exit-yes-btn');
const exitNoBtn = document.getElementById('exit-no-btn');
const playModeModal = document.getElementById('play-mode-modal');
const aiDifficultyModal = document.getElementById('ai-difficulty-modal');
const vsFriendBtn = document.getElementById('vs-friend-btn');
const vsAiBtn = document.getElementById('vs-ai-btn');
const playModeBackBtn = document.getElementById('play-mode-back-btn');
const aiEasyBtn = document.getElementById('ai-easy-btn');
const aiMediumBtn = document.getElementById('ai-medium-btn');
const aiHardBtn = document.getElementById('ai-hard-btn');
const aiDifficultyBackBtn = document.getElementById('ai-difficulty-back-btn');

const musicToggleBtn = document.getElementById('music-toggle');
const musicIntensityInput = document.getElementById('music-intensity');
const editP1Btn = document.getElementById('edit-p1');
const editP2Btn = document.getElementById('edit-p2');
const nameInput = document.getElementById('name-input');
const nameHelp = document.getElementById('name-help');
const configBackBtn = document.getElementById('config-back-btn');
const creditsBackBtn = document.getElementById('credits-back-btn');

const storageKey = 'ttt-settings-v1';
const gameModes = {
  friend: 'friend',
  ai: 'ai'
};
const aiLevels = {
  easy: 'easy',
  medium: 'medium',
  hard: 'hard'
};

const tokens = {
  1: '⚪',
  2: '⬜'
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

const musicNotes = [261.63, 293.66, 329.63, 293.66, 246.94, 293.66];

let settings = loadSettings();

let board = Array(9).fill(0);
let currentPlayer = 1;
let gameOver = false;
let audioCtx;
let winningCells = null;
let musicTimer = null;
let musicIndex = 0;
let editingPlayer = null;
let lastSliderValue = settings.musicIntensity;
let lastSliderSoundAt = 0;
let gameMode = gameModes.friend;
let aiLevel = aiLevels.easy;
let aiStartsNext = false;
let aiMoveTimer = null;
let scoreP1Wins = 0;
let scoreP2Wins = 0;
let audioArmed = false;

function loadSettings() {
  const defaults = {
    musicOn: true,
    musicIntensity: 60,
    player1Name: 'Player 1',
    player2Name: 'Player 2'
  };

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return defaults;
    }

    const parsed = JSON.parse(raw);
    return {
      musicOn: typeof parsed.musicOn === 'boolean' ? parsed.musicOn : defaults.musicOn,
      musicIntensity: Number.isFinite(parsed.musicIntensity) ? Math.max(0, Math.min(100, parsed.musicIntensity)) : defaults.musicIntensity,
      player1Name: defaults.player1Name,
      player2Name: defaults.player2Name
    };
  } catch {
    return defaults;
  }
}

function saveSettings() {
  const persisted = {
    musicOn: settings.musicOn,
    musicIntensity: settings.musicIntensity
  };
  localStorage.setItem(storageKey, JSON.stringify(persisted));
}

function getPlayerName(player) {
  if (gameMode === gameModes.ai && player === 2) {
    return 'AI';
  }

  return player === 1 ? settings.player1Name : settings.player2Name;
}

function isAiTurn() {
  return gameMode === gameModes.ai && currentPlayer === 2;
}

function renderScoreboard() {
  scoreP1NameEl.textContent = getPlayerName(1);
  scoreP2NameEl.textContent = getPlayerName(2);
  scoreP1WinsEl.textContent = String(scoreP1Wins);
  scoreP2WinsEl.textContent = String(scoreP2Wins);
}

function resetScoreboard() {
  scoreP1Wins = 0;
  scoreP2Wins = 0;
  renderScoreboard();
}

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

function musicVolumeMultiplier() {
  return settings.musicIntensity / 100;
}

function playSoftNote(frequency, duration, baseVolume, type, startTime = null) {
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  const start = startTime ?? audioCtx.currentTime;
  const finalVolume = baseVolume * musicVolumeMultiplier();

  oscillator.type = type;
  oscillator.frequency.value = frequency;

  gainNode.gain.setValueAtTime(0.001, start);
  gainNode.gain.exponentialRampToValueAtTime(Math.max(0.001, finalVolume), start + 0.05);
  gainNode.gain.exponentialRampToValueAtTime(0.001, start + duration);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function startBackgroundMusic() {
  if (!settings.musicOn) {
    return;
  }

  if (!ensureAudioContext()) {
    return;
  }

  if (musicTimer) {
    return;
  }

  playSoftNote(196, 1.1, 0.015, 'sine');

  musicTimer = setInterval(() => {
    if (!settings.musicOn) {
      return;
    }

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
  };

  document.addEventListener('pointerdown', startAudio, { once: true, capture: true });
  document.addEventListener('pointermove', startAudio, { once: true, capture: true });
  document.addEventListener('mousemove', startAudio, { once: true, capture: true });
  document.addEventListener('click', startAudio, { once: true, capture: true });
  document.addEventListener('touchstart', startAudio, { once: true, capture: true });
  document.addEventListener('keydown', startAudio, { once: true, capture: true });
}

function stopBackgroundMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

function playMoveSound(player) {
  ensureAudioContext();

  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = 'triangle';
  oscillator.frequency.value = player === 1 ? 530 : 420;

  gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.08, audioCtx.currentTime + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start();
  oscillator.stop(audioCtx.currentTime + 0.15);
}

function playUiClickSound() {
  ensureAudioContext();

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

function playSliderDragSound(isIncreasing) {
  ensureAudioContext();

  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = 'triangle';
  oscillator.frequency.value = isIncreasing ? 520 : 430;

  gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.022, audioCtx.currentTime + 0.008);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.045);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start();
  oscillator.stop(audioCtx.currentTime + 0.05);
}

function playWinSound() {
  ensureAudioContext();

  const notes = [659.25, 830.61, 987.77];
  notes.forEach((frequency, index) => {
    const start = audioCtx.currentTime + index * 0.12;
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;

    gainNode.gain.setValueAtTime(0.001, start);
    gainNode.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.001, start + 0.16);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start(start);
    oscillator.stop(start + 0.17);
  });
}

function playYouWinVoice() {
  if (!('speechSynthesis' in window)) {
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance('You win!');
  utterance.rate = 0.85;
  utterance.pitch = 0.7;
  utterance.volume = 1;

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice = voices.find((voice) => {
    const name = voice.name.toLowerCase();
    return name.includes('david') || name.includes('mark') || name.includes('male');
  });

  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  window.speechSynthesis.speak(utterance);
}

function playDrawEndSound() {
  ensureAudioContext();

  const notes = [523.25, 466.16, 392.0];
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

function drawWinLine(line) {
  const startCell = cells[line[0]].getBoundingClientRect();
  const endCell = cells[line[2]].getBoundingClientRect();
  const boardRect = boardEl.getBoundingClientRect();

  const x1 = startCell.left + startCell.width / 2 - boardRect.left;
  const y1 = startCell.top + startCell.height / 2 - boardRect.top;
  const x2 = endCell.left + endCell.width / 2 - boardRect.left;
  const y2 = endCell.top + endCell.height / 2 - boardRect.top;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);

  winLineEl.style.left = `${x1}px`;
  winLineEl.style.top = `${y1}px`;
  winLineEl.style.width = `${length}px`;
  winLineEl.style.transform = `translateY(-50%) rotate(${angle}deg)`;
  winLineEl.classList.add('visible');
}

function clearWinLine() {
  winLineEl.classList.remove('visible');
  winLineEl.style.width = '0';
}

function updateTurnStatus() {
  statusEl.textContent = isAiTurn() ? 'ai turn' : `${getPlayerName(currentPlayer)} turn`;
}

function syncBoardInteractivity() {
  if (gameOver) {
    boardEl.classList.add('locked');
    disableBoard();
    return;
  }

  const lockBoard = isAiTurn();
  boardEl.classList.toggle('locked', lockBoard);
  cells.forEach((cell, index) => {
    cell.disabled = lockBoard || Boolean(board[index]);
  });
}

function getAvailableMoves(state = board) {
  return state
    .map((value, index) => (value ? null : index))
    .filter((value) => value !== null);
}

function getWinnerOnBoard(state) {
  const line = wins.find(([a, b, c]) => state[a] && state[a] === state[b] && state[a] === state[c]);
  if (!line) {
    return 0;
  }

  return state[line[0]];
}

function findWinningMoveForPlayer(player, state = board) {
  const moves = getAvailableMoves(state);
  for (const move of moves) {
    const test = state.slice();
    test[move] = player;
    if (getWinnerOnBoard(test) === player) {
      return move;
    }
  }
  return null;
}

function randomMoveFrom(list) {
  if (!list.length) {
    return null;
  }

  const index = Math.floor(Math.random() * list.length);
  return list[index];
}

function getHardAiMoveWithTurn(state, turn, depth = 0) {
  const winner = getWinnerOnBoard(state);
  if (winner === 2) {
    return { score: 10 - depth };
  }
  if (winner === 1) {
    return { score: depth - 10 };
  }

  const moves = getAvailableMoves(state);
  if (!moves.length) {
    return { score: 0 };
  }

  if (turn === 2) {
    let bestScore = -Infinity;
    let bestMove = moves[0];
    for (const move of moves) {
      const next = state.slice();
      next[move] = 2;
      const result = getHardAiMoveWithTurn(next, 1, depth + 1);
      if (result.score > bestScore) {
        bestScore = result.score;
        bestMove = move;
      }
    }
    return { move: bestMove, score: bestScore };
  }

  let bestScore = Infinity;
  let bestMove = moves[0];
  for (const move of moves) {
    const next = state.slice();
    next[move] = 1;
    const result = getHardAiMoveWithTurn(next, 2, depth + 1);
    if (result.score < bestScore) {
      bestScore = result.score;
      bestMove = move;
    }
  }
  return { move: bestMove, score: bestScore };
}

function chooseEasyAiMove() {
  const moves = getAvailableMoves();
  const edges = moves.filter((move) => [1, 3, 5, 7].includes(move));
  const corners = moves.filter((move) => [0, 2, 6, 8].includes(move));
  const center = moves.filter((move) => move === 4);

  const winningMove = findWinningMoveForPlayer(2);
  if (winningMove !== null && Math.random() < 0.2) {
    return winningMove;
  }

  const blockMove = findWinningMoveForPlayer(1);
  if (blockMove !== null && Math.random() < 0.2) {
    return blockMove;
  }

  return randomMoveFrom(edges) ?? randomMoveFrom(corners) ?? randomMoveFrom(center);
}

function chooseMediumAiMove() {
  const winningMove = findWinningMoveForPlayer(2);
  if (winningMove !== null) {
    return winningMove;
  }

  const blockMove = findWinningMoveForPlayer(1);
  if (blockMove !== null && Math.random() < 0.7) {
    return blockMove;
  }

  if (Math.random() < 0.65) {
    return getHardAiMoveWithTurn(board.slice(), 2).move;
  }

  return randomMoveFrom(getAvailableMoves());
}

function chooseHardAiMove() {
  return getHardAiMoveWithTurn(board.slice(), 2).move;
}

function chooseAiMove() {
  if (aiLevel === aiLevels.easy) {
    return chooseEasyAiMove();
  }
  if (aiLevel === aiLevels.medium) {
    return chooseMediumAiMove();
  }
  return chooseHardAiMove();
}

function queueAiMove() {
  if (!isAiTurn() || gameOver) {
    return;
  }

  if (aiMoveTimer) {
    clearTimeout(aiMoveTimer);
  }

  aiMoveTimer = setTimeout(() => {
    aiMoveTimer = null;
    if (!isAiTurn() || gameOver) {
      return;
    }

    const aiMove = chooseAiMove();
    if (aiMove !== null && aiMove !== undefined) {
      handleMove(aiMove, true);
    }
  }, 320);
}

function handleMove(index, fromAi = false) {
  if (gameOver || board[index] || (isAiTurn() && !fromAi)) {
    return;
  }

  board[index] = currentPlayer;
  cells[index].textContent = tokens[currentPlayer];
  cells[index].classList.add(`player-${currentPlayer}`);
  playMoveSound(currentPlayer);

  winningCells = getWinningLine();
  if (winningCells) {
    gameOver = true;
    drawWinLine(winningCells);
    statusEl.textContent = gameMode === gameModes.ai && currentPlayer === 2 ? 'ai wins' : `${getPlayerName(currentPlayer)} wins!`;
    if (currentPlayer === 1) {
      scoreP1Wins += 1;
    } else {
      scoreP2Wins += 1;
    }
    renderScoreboard();
    playWinSound();
    if (gameMode !== gameModes.ai || currentPlayer === 1) {
      playYouWinVoice();
    }
    disableBoard();
    return;
  }

  if (board.every(Boolean)) {
    gameOver = true;
    statusEl.textContent = "It's a draw!";
    playDrawEndSound();
    disableBoard();
    return;
  }

  currentPlayer = currentPlayer === 1 ? 2 : 1;
  updateTurnStatus();
  syncBoardInteractivity();
  queueAiMove();
}

function getWinningLine() {
  return wins.find(([a, b, c]) => {
    return board[a] && board[a] === board[b] && board[a] === board[c];
  });
}

function disableBoard() {
  cells.forEach((cell) => {
    cell.disabled = true;
  });
}

function enableBoard() {
  cells.forEach((cell) => {
    cell.disabled = false;
  });
}

function resetGame() {
  if (aiMoveTimer) {
    clearTimeout(aiMoveTimer);
    aiMoveTimer = null;
  }

  board = Array(9).fill(0);
  if (gameMode === gameModes.ai) {
    currentPlayer = aiStartsNext ? 2 : 1;
    aiStartsNext = !aiStartsNext;
  } else {
    currentPlayer = 1;
  }
  gameOver = false;
  winningCells = null;

  cells.forEach((cell) => {
    cell.textContent = '';
    cell.classList.remove('player-1', 'player-2');
  });

  clearWinLine();
  updateTurnStatus();
  syncBoardInteractivity();
  queueAiMove();
}

function showOnlyScreen(screenEl) {
  [menuScreen, gameScreen, configScreen, creditsScreen].forEach((screen) => {
    screen.classList.add('hidden');
  });
  screenEl.classList.remove('hidden');
}

function showMenu() {
  if (aiMoveTimer) {
    clearTimeout(aiMoveTimer);
    aiMoveTimer = null;
  }

  closeNameEditor();
  closeExitModal();
  closePlayModeModals();
  resetScoreboard();
  showOnlyScreen(menuScreen);
  startBackgroundMusic();
}

function showGame() {
  closeNameEditor();
  closePlayModeModals();
  renderScoreboard();
  showOnlyScreen(gameScreen);
  resetGame();
  startBackgroundMusic();
}

function showConfig() {
  closeExitModal();
  closePlayModeModals();
  showOnlyScreen(configScreen);
  updateConfigUi();
  startBackgroundMusic();
}

function showCredits() {
  closeExitModal();
  closeNameEditor();
  closePlayModeModals();
  showOnlyScreen(creditsScreen);
  startBackgroundMusic();
}

function openExitModal() {
  closePlayModeModals();
  exitModal.classList.remove('hidden');
}

function closeExitModal() {
  exitModal.classList.add('hidden');
}

function openPlayModeModal() {
  closeExitModal();
  aiDifficultyModal.classList.add('hidden');
  playModeModal.classList.remove('hidden');
}

function openAiDifficultyModal() {
  playModeModal.classList.add('hidden');
  aiDifficultyModal.classList.remove('hidden');
}

function closePlayModeModals() {
  playModeModal.classList.add('hidden');
  aiDifficultyModal.classList.add('hidden');
}

function startVsFriendGame() {
  gameMode = gameModes.friend;
  showGame();
}

function startVsAiGame(level) {
  gameMode = gameModes.ai;
  aiLevel = level;
  aiStartsNext = false;
  showGame();
}

function exitGameTab() {
  // Best effort: modern browsers may block closing tabs not opened by script.
  window.open('', '_self');
  window.close();

  if (!window.closed) {
    document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-items:center;font-family:Trebuchet MS,Segoe UI,sans-serif;background:#f1efe9;color:#1e2b2f;padding:1rem;text-align:center;">You can now close this tab.</div>';
  }
}

function updateConfigUi() {
  musicToggleBtn.textContent = settings.musicOn ? 'On' : 'Off';
  musicToggleBtn.style.background = settings.musicOn ? '#2e8b57' : '#7a7a7a';

  musicIntensityInput.value = String(settings.musicIntensity);
  musicIntensityInput.disabled = !settings.musicOn;

  editP1Btn.textContent = settings.player1Name;
  editP2Btn.textContent = settings.player2Name;
  renderScoreboard();
}

function openNameEditor(player) {
  editingPlayer = player;

  nameInput.classList.remove('hidden');
  nameHelp.classList.remove('hidden');

  nameInput.value = '';
  nameInput.focus();
  nameInput.select();
}

function closeNameEditor() {
  editingPlayer = null;
  nameInput.classList.add('hidden');
  nameHelp.classList.add('hidden');
  nameInput.value = '';
}

function saveEditedName() {
  if (!editingPlayer) {
    return;
  }

  const typed = nameInput.value.slice(0, 10);
  const cleaned = typed.trim();

  if (cleaned) {
    if (editingPlayer === 1) {
      settings.player1Name = cleaned;
    } else {
      settings.player2Name = cleaned;
    }

    saveSettings();
    updateConfigUi();
    updateTurnStatus();
  }

  closeNameEditor();
}

function handleMusicToggle() {
  settings.musicOn = !settings.musicOn;
  saveSettings();
  updateConfigUi();

  if (settings.musicOn) {
    startBackgroundMusic();
  } else {
    stopBackgroundMusic();
  }
}

function handleMusicIntensityChange() {
  const nextValue = Number(musicIntensityInput.value);
  const now = performance.now();
  const isIncreasing = nextValue >= lastSliderValue;

  if (now - lastSliderSoundAt > 45) {
    playSliderDragSound(isIncreasing);
    lastSliderSoundAt = now;
  }

  settings.musicIntensity = nextValue;
  lastSliderValue = nextValue;
  saveSettings();
}

window.addEventListener('resize', () => {
  if (winningCells) {
    drawWinLine(winningCells);
  }
});

cells.forEach((cell, index) => {
  cell.addEventListener('click', () => handleMove(index));
});

playBtn.addEventListener('click', openPlayModeModal);
playOnlineBtn.addEventListener('click', () => {
  window.location.href = 'online.html';
});
configBtn.addEventListener('click', showConfig);
creditsBtn.addEventListener('click', showCredits);
exitBtn.addEventListener('click', openExitModal);
exitNoBtn.addEventListener('click', closeExitModal);
exitYesBtn.addEventListener('click', exitGameTab);
vsFriendBtn.addEventListener('click', startVsFriendGame);
vsAiBtn.addEventListener('click', openAiDifficultyModal);
playModeBackBtn.addEventListener('click', closePlayModeModals);
aiEasyBtn.addEventListener('click', () => startVsAiGame(aiLevels.easy));
aiMediumBtn.addEventListener('click', () => startVsAiGame(aiLevels.medium));
aiHardBtn.addEventListener('click', () => startVsAiGame(aiLevels.hard));
aiDifficultyBackBtn.addEventListener('click', () => {
  aiDifficultyModal.classList.add('hidden');
  playModeModal.classList.remove('hidden');
});
menuBtn.addEventListener('click', showMenu);
resetBtn.addEventListener('click', resetGame);
configBackBtn.addEventListener('click', showMenu);
creditsBackBtn.addEventListener('click', showMenu);
musicToggleBtn.addEventListener('click', handleMusicToggle);
musicIntensityInput.addEventListener('input', handleMusicIntensityChange);
editP1Btn.addEventListener('click', () => openNameEditor(1));
editP2Btn.addEventListener('click', () => openNameEditor(2));

document.querySelectorAll('button').forEach((button) => {
  button.addEventListener('click', playUiClickSound);
});

nameInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    saveEditedName();
  }
});

updateConfigUi();
updateTurnStatus();
showMenu();
armAudioOnFirstInteraction();

window.addEventListener('pageshow', () => {
  startBackgroundMusic();
});

window.addEventListener('focus', () => {
  startBackgroundMusic();
});


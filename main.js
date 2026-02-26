// main.js - versión corregida
let board = null;
let game = null;
let aiDepth = 2;
let moveHistory = [];
let replayInterval = null;
let replayIndex = 0;

const difficultyInput = document.getElementById('difficulty');
const diffValue = document.getElementById('diffValue');
const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');
const undoBtn = document.getElementById('undoBtn');
const analyzeBtn = document.getElementById('analyzeBtn');
const statusEl = document.getElementById('status');

const modal = document.getElementById('analysisModal');
const closeModal = document.getElementById('closeModal');
const movesList = document.getElementById('movesList');
const materialTable = document.getElementById('materialTable');
const prevMoveBtn = document.getElementById('prevMove');
const nextMoveBtn = document.getElementById('nextMove');
const startReplayBtn = document.getElementById('startReplay');
const stopReplayBtn = document.getElementById('stopReplay');

diffValue.textContent = difficultyInput.value;
difficultyInput.addEventListener('input', () => {
  aiDepth = parseInt(difficultyInput.value, 10);
  diffValue.textContent = aiDepth;
});

startBtn.addEventListener('click', startGame);
resetBtn.addEventListener('click', resetGame);
undoBtn.addEventListener('click', undoMove);
analyzeBtn.addEventListener('click', openAnalysis);

closeModal.addEventListener('click', () => modal.style.display = 'none');
window.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });

prevMoveBtn.addEventListener('click', () => stepReplay(-1));
nextMoveBtn.addEventListener('click', () => stepReplay(1));
startReplayBtn.addEventListener('click', startReplay);
stopReplayBtn.addEventListener('click', stopReplay);

// Inicializar tras carga completa del DOM y librerías
document.addEventListener('DOMContentLoaded', () => {
  // Verificar que las librerías estén disponibles
  if (typeof Chess === 'undefined' || typeof Chessboard === 'undefined') {
    statusEl.textContent = 'Error: faltan librerías chess.js o chessboard.js (ver consola).';
    console.error('Chess o Chessboard no están definidos. Revisa las rutas CDN.');
    return;
  }
  startGame();
});

function cfgOptions() {
  return {
    draggable: true,
    position: 'start',
    onDrop: onDrop,
    onSnapEnd: onSnapEnd,
    orientation: 'white'
  };
}

function startGame(){
  game = new Chess();
  moveHistory = [];
  // destruir tablero anterior si existe
  if (board && typeof board.destroy === 'function') board.destroy();
  board = Chessboard('board', cfgOptions());
  statusEl.textContent = 'Turno: blancas';
  analyzeBtn.disabled = true;
}

function resetGame(){
  startGame();
}

function onDrop(source, target, piece, newPos, oldPos, orientation){
  const move = game.move({ from: source, to: target, promotion: 'q' });
  if (move === null) return 'snapback';
  moveHistory.push(move.san);
  board.position(game.fen());
  updateStatus();
  if (!game.game_over()) {
    setTimeout(makeAIMove, 200);
  } else {
    endGame();
  }
}

function onSnapEnd(){
  board.position(game.fen());
}

function updateStatus(){
  let moveColor = (game.turn() === 'w') ? 'blancas' : 'negras';
  let status = `Turno: ${moveColor}`;
  if (game.in_check()) status += ' — jaque';
  statusEl.textContent = status;
  if (game.game_over()) endGame();
}

function endGame(){
  analyzeBtn.disabled = false;
  let result = 'Partida terminada: ';
  if (game.in_checkmate()) {
    result += (game.turn() === 'w') ? 'Negras ganan por jaque mate' : 'Blancas ganan por jaque mate';
  } else if (game.in_draw()) {
    result += 'Empate';
  } else {
    result += 'Final';
  }
  statusEl.textContent = result;
}

function undoMove(){
  if (!game || game.history().length === 0) return;
  game.undo();
  // si queda movimiento de la IA (par), deshacer otro para volver al turno del jugador
  if (game.history().length % 2 === 1) {
    game.undo();
  }
  board.position(game.fen());
  updateStatus();
}

// IA: minimax con poda alpha-beta (versión simple)
const pieceValue = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

function makeAIMove(){
  const depth = Math.max(1, Math.min(5, aiDepth));
  const best = minimaxRoot(depth, game, true);
  if (best && best.move) {
    // best.move es objeto verbose; aplicar game.move para obtener .san
    const played = game.move(best.move);
    if (played) {
      moveHistory.push(played.san);
      board.position(game.fen());
      updateStatus();
    }
  }
}

function minimaxRoot(depth, gameState, isMaximisingPlayer) {
  const newGameMoves = gameState.moves({ verbose: true });
  let bestMove = null;
  let bestValue = -Infinity;
  for (let i = 0; i < newGameMoves.length; i++) {
    const move = newGameMoves[i];
    gameState.move(move);
    const value = minimax(depth - 1, gameState, -Infinity, Infinity, !isMaximisingPlayer);
    gameState.undo();
    if (value > bestValue) {
      bestValue = value;
      bestMove = move;
    }
  }
  return { move: bestMove, value: bestValue };
}

function minimax(depth, gameState, alpha, beta, isMaximisingPlayer) {
  if (depth === 0) {
    return evaluateBoard(gameState.board());
  }
  const moves = gameState.moves({ verbose: true });
  if (isMaximisingPlayer) {
    let maxEval = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      gameState.move(moves[i]);
      const evalv = minimax(depth - 1, gameState, alpha, beta, false);
      gameState.undo();
      if (evalv > maxEval) maxEval = evalv;
      if (evalv > alpha) alpha = evalv;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (let i = 0; i < moves.length; i++) {
      gameState.move(moves[i]);
      const evalv = minimax(depth - 1, gameState, alpha, beta, true);
      gameState.undo();
      if (evalv < minEval) minEval = evalv;
      if (evalv < beta) beta = evalv;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

function evaluateBoard(boardArr) {
  let total = 0;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const piece = boardArr[i][j];
      if (piece) {
        const val = pieceValue[piece.type] || 0;
        total += (piece.color === 'w') ? val : -val;
      }
    }
  }
  return total;
}

// ANÁLISIS
function openAnalysis(){
  modal.style.display = 'block';
  const history = game.history({ verbose: true });
  let text = '';
  for (let i = 0; i < history.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const white = history[i] ? history[i].san : '';
    const black = history[i+1] ? history[i+1].san : '';
    text += `${moveNum}. ${white} ${black}\n`;
  }
  movesList.textContent = text || 'No hay movimientos';

  const tempGame = new Chess();
  let rows = '<table><tr><th>Movimiento</th><th>FEN</th><th>Balance material</th></tr>';
  rows += `<tr><td>Inicio</td><td>${tempGame.fen()}</td><td>${materialBalance(tempGame.board())}</td></tr>`;
  const moves = game.history({ verbose: true });
  for (let i = 0; i < moves.length; i++) {
    tempGame.move(moves[i]);
    rows += `<tr><td>${i+1}. ${moves[i].san}</td><td>${tempGame.fen()}</td><td>${materialBalance(tempGame.board())}</td></tr>`;
  }
  rows += '</table>';
  materialTable.innerHTML = rows;

  replayIndex = 0;
  board.position('start');
}

function materialBalance(boardArr) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = boardArr[r][c];
      if (p) {
        score += (p.color === 'w' ? 1 : -1) * (pieceValue[p.type] || 0);
      }
    }
  }
  return (score/100).toFixed(2);
}

function stepReplay(dir) {
  const moves = game.history({ verbose: true });
  replayIndex = Math.max(0, Math.min(moves.length, replayIndex + dir));
  const temp = new Chess();
  for (let i = 0; i < replayIndex; i++) temp.move(moves[i]);
  board.position(temp.fen());
}

function startReplay() {
  stopReplay();
  replayIndex = 0;
  const moves = game.history({ verbose: true });
  replayInterval = setInterval(() => {
    if (replayIndex > moves.length) {
      stopReplay();
      return;
    }
    const temp = new Chess();
    for (let i = 0; i < replayIndex; i++) temp.move(moves[i]);
    board.position(temp.fen());
    replayIndex++;
    if (replayIndex > moves.length) stopReplay();
  }, 700);
}

function stopReplay() {
  if (replayInterval) {
    clearInterval(replayInterval);
    replayInterval = null;
  }
}

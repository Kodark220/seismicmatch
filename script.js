const PAIR_POOL = [
  ["What is Seismic?", "A privacy enabled blockchain for fintechs"],
  ["What secures Seismic nodes?", "Trusted Execution Environments (TEE)"],
  ["What is a shielded write?", "Write to contracts with encrypted calldata"],
  ["What is a signed read?", "Signed eth_call as a specific address"],
  ["What is a Seismic transaction?", "A new tx type with encrypted calldata"],
  ["What does CLOAD do?", "Loads shielded data from storage"],
  ["What does CSTORE do?", "Writes shielded data to storage"],
  ["What went live in March 2025?", "Seismic developer testnet"],
  ["What is Cred on Seismic?", "A private credit service"],
  ["What does Brookwell build?", "Pay via legacy rails and earn DeFi yield"],
  ["What is NIBBLE?", "The first Seismic app"],
  ["What is Quartz?", "A consensus client for Reth"],
  ["What is Seismic Reth?", "An execution client with privacy"],
  ["What is Specie building?", "A global account for trade businesses on Seismic"],
];
const ROUND_PAIR_COUNT = 6;

const boardEl = document.getElementById("board");
const template = document.getElementById("cardTemplate");
const movesEl = document.getElementById("moves");
const timeEl = document.getElementById("time");
const playerNameEl = document.getElementById("playerName");
const dailyBestEl = document.getElementById("dailyBest");
const leaderboardListEl = document.getElementById("leaderboardList");
const restartBtn = document.getElementById("restartBtn");
const challengeDateEl = document.getElementById("challengeDate");

const todayKey = new Date().toISOString().slice(0, 10);
const storageKey = `seismic-privacy-match-${todayKey}`; // Fallback when API is unavailable.
const playerNameKey = "seismic-privacy-player";

let firstCard = null;
let secondCard = null;
let lockBoard = false;
let matches = 0;
let moves = 0;
let timerId = null;
let startTime = null;
let currentPairCount = ROUND_PAIR_COUNT;
let lastRoundSignature = "";
let currentPlayer = "";

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = Math.floor(totalSeconds % 60)
    .toString()
    .padStart(2, "0");
  return `${mins}:${secs}`;
}

function elapsedSeconds() {
  if (!startTime) return 0;
  return (Date.now() - startTime) / 1000;
}

function updateTimer() {
  timeEl.textContent = formatTime(elapsedSeconds());
}

function startTimer() {
  if (timerId) return;
  startTime = Date.now();
  timerId = setInterval(updateTimer, 200);
}

function stopTimer() {
  clearInterval(timerId);
  timerId = null;
}

function resetState() {
  firstCard = null;
  secondCard = null;
  lockBoard = false;
  matches = 0;
  moves = 0;
  movesEl.textContent = "0";
  stopTimer();
  startTime = null;
  timeEl.textContent = "00:00";
}

function sortScores(scores) {
  return [...scores].sort((a, b) => (a.time === b.time ? a.moves - b.moves : a.time - b.time));
}

function getLocalScores() {
  return JSON.parse(localStorage.getItem(storageKey) || "[]");
}

function saveLocalScore(entry) {
  const sorted = sortScores([...getLocalScores(), entry]).slice(0, 10);
  localStorage.setItem(storageKey, JSON.stringify(sorted));
  return sorted;
}

async function fetchDailyScores() {
  const response = await fetch(`/api/scores?date=${encodeURIComponent(todayKey)}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch scores (${response.status})`);
  }
  const data = await response.json();
  return Array.isArray(data.scores) ? data.scores : [];
}

async function submitScore(entry) {
  const response = await fetch("/api/scores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entry),
  });
  if (!response.ok) {
    throw new Error(`Failed to submit score (${response.status})`);
  }
  const data = await response.json();
  return Array.isArray(data.scores) ? data.scores : [];
}

function renderLeaderboardFromScores(scores) {
  leaderboardListEl.innerHTML = "";

  if (!scores.length) {
    const li = document.createElement("li");
    li.textContent = "No entries yet. Be the first run today.";
    leaderboardListEl.appendChild(li);
    dailyBestEl.textContent = "--";
    return;
  }

  scores.forEach((score) => {
    const li = document.createElement("li");
    li.textContent = `${score.name} - ${formatTime(score.time)} (${score.moves} moves)`;
    leaderboardListEl.appendChild(li);
  });
  dailyBestEl.textContent = `${formatTime(scores[0].time)} / ${scores[0].moves}m`;
}

async function saveScore(seconds) {
  const entry = {
    name: currentPlayer || "Player",
    date: todayKey,
    time: Math.round(seconds),
    moves,
  };

  try {
    const serverScores = await submitScore(entry);
    renderLeaderboardFromScores(sortScores(serverScores));
    return;
  } catch {
    const localScores = saveLocalScore(entry);
    renderLeaderboardFromScores(localScores);
  }
}

async function renderLeaderboard() {
  try {
    const serverScores = await fetchDailyScores();
    renderLeaderboardFromScores(sortScores(serverScores));
    return;
  } catch {
    const localScores = sortScores(getLocalScores());
    renderLeaderboardFromScores(localScores);
  }
}

async function finishRound() {
  stopTimer();
  const finalSeconds = elapsedSeconds();
  timeEl.textContent = formatTime(finalSeconds);
  await saveScore(finalSeconds);
}

function checkForMatch() {
  const isMatch = firstCard.dataset.pairId === secondCard.dataset.pairId;
  if (isMatch) {
    firstCard.classList.add("matched");
    secondCard.classList.add("matched");
    firstCard.disabled = true;
    secondCard.disabled = true;
    firstCard = null;
    secondCard = null;
    matches += 1;
    if (matches === currentPairCount) {
      setTimeout(() => {
        finishRound();
      }, 300);
    }
    return;
  }

  lockBoard = true;
  setTimeout(() => {
    firstCard.classList.remove("flipped");
    secondCard.classList.remove("flipped");
    firstCard = null;
    secondCard = null;
    lockBoard = false;
  }, 700);
}

function onCardClick(event) {
  const card = event.currentTarget;
  if (lockBoard || card === firstCard || card.classList.contains("matched")) return;
  if (!timerId) startTimer();

  card.classList.add("flipped");

  if (!firstCard) {
    firstCard = card;
    return;
  }

  secondCard = card;
  moves += 1;
  movesEl.textContent = String(moves);
  checkForMatch();
}

function buildDeck() {
  let selectedPairs = [];
  let roundSignature = "";

  // Avoid repeating the exact same set of round questions back-to-back.
  for (let i = 0; i < 12; i += 1) {
    selectedPairs = shuffle(PAIR_POOL).slice(0, ROUND_PAIR_COUNT);
    roundSignature = selectedPairs
      .map(([prompt]) => prompt)
      .sort()
      .join("|");
    if (roundSignature !== lastRoundSignature) break;
  }
  lastRoundSignature = roundSignature;

  currentPairCount = selectedPairs.length;
  const cards = selectedPairs.flatMap(([left, right], pairId) => [
    { pairId: String(pairId), text: left },
    { pairId: String(pairId), text: right },
  ]);
  return shuffle(cards);
}

function renderBoard() {
  boardEl.innerHTML = "";
  const deck = buildDeck();

  deck.forEach((entry) => {
    const node = template.content.firstElementChild.cloneNode(true);
    node.dataset.pairId = entry.pairId;
    node.querySelector(".card-back").textContent = entry.text;
    node.addEventListener("click", onCardClick);
    boardEl.appendChild(node);
  });
}

function startRound() {
  resetState();
  renderBoard();
}

function loadCurrentPlayer() {
  const queryName = new URLSearchParams(window.location.search).get("username");
  if (queryName) {
    const clean = queryName.trim().slice(0, 20) || "Player";
    localStorage.setItem(playerNameKey, clean);
    return clean;
  }
  const saved = localStorage.getItem(playerNameKey);
  if (saved) return saved;
  window.location.href = "index.html";
  return "";
}

currentPlayer = loadCurrentPlayer();
if (playerNameEl) {
  playerNameEl.textContent = currentPlayer || "Player";
}

challengeDateEl.textContent = todayKey;
restartBtn.addEventListener("click", startRound);
renderLeaderboard();
startRound();

const http = require("http");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const SCORES_FILE = path.join(DATA_DIR, "scores.json");
const MAX_BODY_BYTES = 10 * 1024;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

async function ensureDataStore() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  try {
    await fsp.access(SCORES_FILE);
  } catch {
    await fsp.writeFile(SCORES_FILE, "[]", "utf8");
  }
}

function safeDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

async function readAllScores() {
  await ensureDataStore();
  const raw = await fsp.readFile(SCORES_FILE, "utf8");
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function writeAllScores(scores) {
  await ensureDataStore();
  await fsp.writeFile(SCORES_FILE, JSON.stringify(scores, null, 2), "utf8");
}

function topDailyScores(scores, dateKey) {
  return scores
    .filter((s) => s.date === dateKey)
    .sort((a, b) => (a.time === b.time ? a.moves - b.moves : a.time - b.time))
    .slice(0, 10);
}

async function handleGetScores(reqUrl, res) {
  const date = safeDateKey(reqUrl.searchParams.get("date") || "");
  if (!date) {
    sendJson(res, 400, { error: "Missing or invalid date. Use YYYY-MM-DD." });
    return;
  }

  const all = await readAllScores();
  const daily = topDailyScores(all, date).map(({ name, time, moves, date: d }) => ({
    name,
    time,
    moves,
    date: d,
  }));
  sendJson(res, 200, { scores: daily });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function normalizeIncomingScore(payload) {
  const name = String(payload.name || "Player").trim().slice(0, 20) || "Player";
  const date = safeDateKey(String(payload.date || ""));
  const time = Number(payload.time);
  const moves = Number(payload.moves);

  if (!date) {
    return { error: "Invalid date. Use YYYY-MM-DD." };
  }
  if (!Number.isFinite(time) || time < 1 || time > 3600) {
    return { error: "Invalid time value." };
  }
  if (!Number.isFinite(moves) || moves < 1 || moves > 500) {
    return { error: "Invalid moves value." };
  }

  return {
    score: {
      name,
      date,
      time: Math.round(time),
      moves: Math.round(moves),
      createdAt: new Date().toISOString(),
    },
  };
}

async function handlePostScore(req, res) {
  const body = await readJsonBody(req);
  const { score, error } = normalizeIncomingScore(body);
  if (error) {
    sendJson(res, 400, { error });
    return;
  }

  const all = await readAllScores();
  all.push(score);

  // Keep file size bounded while preserving recent history.
  const kept = all.slice(-5000);
  await writeAllScores(kept);

  const daily = topDailyScores(kept, score.date).map(({ name, time, moves, date }) => ({
    name,
    time,
    moves,
    date,
  }));
  sendJson(res, 201, { ok: true, scores: daily });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function sendText(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

async function serveStatic(reqUrl, res) {
  let pathname = reqUrl.pathname;
  if (pathname === "/") pathname = "/index.html";
  if (pathname === "/game") pathname = "/game.html";

  const normalized = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(ROOT_DIR, normalized);

  if (!filePath.startsWith(ROOT_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) {
      sendText(res, 404, "Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": mime });
    fs.createReadStream(filePath).pipe(res);
  } catch {
    sendText(res, 404, "Not found");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (reqUrl.pathname === "/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (reqUrl.pathname === "/api/scores" && req.method === "GET") {
      await handleGetScores(reqUrl, res);
      return;
    }

    if (reqUrl.pathname === "/api/scores" && req.method === "POST") {
      await handlePostScore(req, res);
      return;
    }

    await serveStatic(reqUrl, res);
  } catch (error) {
    sendJson(res, 500, { error: "Server error", detail: error.message });
  }
});

server.listen(PORT, async () => {
  await ensureDataStore();
  console.log(`Server running on http://localhost:${PORT}`);
});

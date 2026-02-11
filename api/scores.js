const { sql } = require("@vercel/postgres");

function safeDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function normalizeIncomingScore(payload) {
  const name = String(payload.name || "Player").trim().slice(0, 20) || "Player";
  const date = safeDateKey(String(payload.date || ""));
  const time = Number(payload.time);
  const moves = Number(payload.moves);

  if (!date) return { error: "Invalid date. Use YYYY-MM-DD." };
  if (!Number.isFinite(time) || time < 1 || time > 3600) return { error: "Invalid time value." };
  if (!Number.isFinite(moves) || moves < 1 || moves > 500) return { error: "Invalid moves value." };

  return {
    score: {
      name,
      date,
      time: Math.round(time),
      moves: Math.round(moves),
    },
  };
}

async function ensureScoresTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS scores (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(20) NOT NULL,
      score_date DATE NOT NULL,
      time_seconds INTEGER NOT NULL,
      moves INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_scores_date_rank
    ON scores (score_date, time_seconds, moves, created_at);
  `;
}

async function fetchDailyTop(dateKey) {
  const { rows } = await sql`
    SELECT
      name,
      time_seconds AS time,
      moves,
      TO_CHAR(score_date, 'YYYY-MM-DD') AS date
    FROM scores
    WHERE score_date = ${dateKey}::date
    ORDER BY time_seconds ASC, moves ASC, created_at ASC
    LIMIT 10;
  `;
  return rows;
}

module.exports = async (req, res) => {
  try {
    await ensureScoresTable();

    if (req.method === "GET") {
      const date = safeDateKey(String(req.query.date || ""));
      if (!date) {
        return res.status(400).json({ error: "Missing or invalid date. Use YYYY-MM-DD." });
      }
      const scores = await fetchDailyTop(date);
      return res.status(200).json({ scores });
    }

    if (req.method === "POST") {
      const payload =
        typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      const { score, error } = normalizeIncomingScore(payload);
      if (error) {
        return res.status(400).json({ error });
      }

      await sql`
        INSERT INTO scores (name, score_date, time_seconds, moves)
        VALUES (${score.name}, ${score.date}::date, ${score.time}, ${score.moves});
      `;

      const scores = await fetchDailyTop(score.date);
      return res.status(201).json({ ok: true, scores });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (error) {
    return res.status(500).json({
      error: "Server error",
      detail: error && error.message ? error.message : "Unknown error",
    });
  }
};

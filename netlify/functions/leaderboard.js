import { getStore } from "@netlify/blobs";

const DEFAULT_BOARD = [
  { username: "NightBot AI", wins: 0, losses: 0 }
];

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });

function cleanName(raw) {
  return String(raw || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 15);
}

function applyResult(list, winnerName, loserName) {
  const cleanWinner = cleanName(winnerName);
  const cleanLoser = cleanName(loserName);
  if (!cleanWinner || !cleanLoser) {
    return { valid: false, board: list };
  }

  const next = Array.isArray(list)
    ? list.map((x) => ({
        username: cleanName(x?.username),
        wins: Number(x?.wins || 0),
        losses: Number(x?.losses || 0)
      })).filter((x) => x.username)
    : DEFAULT_BOARD.map((x) => ({ ...x }));

  const upsert = (name) => {
    let entry = next.find((row) => row.username.toLowerCase() === name.toLowerCase());
    if (!entry) {
      entry = { username: name, wins: 0, losses: 0 };
      next.push(entry);
    }
    return entry;
  };

  const w = upsert(cleanWinner);
  const l = upsert(cleanLoser);
  w.wins += 1;
  l.losses += 1;

  next.sort((a, b) => b.wins - a.wins || a.losses - b.losses);
  return { valid: true, board: next };
}

export default async (request) => {
  const store = getStore("cricmath_leaderboard");
  const key = "global_v1";

  if (request.method === "GET") {
    const board = (await store.get(key, { type: "json" })) || DEFAULT_BOARD;
    return json(200, { leaderboard: board });
  }

  if (request.method === "POST") {
    let payload = null;
    try {
      payload = await request.json();
    } catch (_) {
      return json(400, { error: "Invalid JSON" });
    }

    const current = (await store.get(key, { type: "json" })) || DEFAULT_BOARD;
    const result = applyResult(current, payload?.winnerName, payload?.loserName);
    if (!result.valid) {
      return json(400, { error: "winnerName and loserName are required" });
    }

    await store.setJSON(key, result.board);
    return json(200, { leaderboard: result.board });
  }

  return json(405, { error: "Method not allowed" });
};

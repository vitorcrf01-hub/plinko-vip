
import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, "public");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "troque-esta-senha";

app.use(express.json());
app.use(express.static(PUBLIC_DIR));

let queue = [];
let current = null;
let lastResult = null;
let spinning = false;

const registrations = new Map();
const COOLDOWN = 24 * 60 * 60 * 1000;

const prizes = [
  10000, 0, 4000, 1500, 9000, 3500, 6000,
  0, 7000, 1000, 0, 7500, 2000, 0,
  5000, 3000, 8000
];

// Chances iniciais: soma de 100%.
const DEFAULT_CHANCES = [
  0.74, 11.11, 5.93, 8.89, 0.74, 6.67,
  2.96, 11.11, 1.48, 8.89, 11.11, 0.74,
  7.41, 11.11, 3.70, 5.93, 1.48
];

const CHANCES_FILE = path.join(__dirname, "chances.json");

let chances = [...DEFAULT_CHANCES];

async function loadChances() {
  try {
    const data = await fs.readFile(CHANCES_FILE, "utf8");
    const saved = JSON.parse(data);

    if (
      Array.isArray(saved) &&
      saved.length === 17 &&
      saved.every(v => Number.isFinite(v) && v >= 0) &&
      saved.reduce((a, b) => a + b, 0) > 0
    ) {
      chances = saved;
    }
  } catch {
    await saveChances();
  }
}

async function saveChances() {
  await fs.writeFile(
    CHANCES_FILE,
    JSON.stringify(chances, null, 2),
    "utf8"
  );
}

function admin(req, res, next) {
  const token = req.get("x-admin-password");

  if (!token || token !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Senha incorreta." });
  }

  next();
}

function publicState() {
  const safeCurrent = current
    ? {
        id: current.id,
        name: current.name,
        startedAt: current.startedAt
      }
    : null;

  return { queue, current: safeCurrent, lastResult, spinning };
}

function adminState() {
  return {
    queue,
    current,
    lastResult,
    spinning,
    cooldowns: [...registrations.entries()]
      .map(([name, at]) => ({
        name,
        at,
        remaining: Math.max(0, COOLDOWN - (Date.now() - at))
      }))
      .filter(x => x.remaining > 0)
  };
}

function drawPrizeIndex() {
  const total = chances.reduce((a, b) => a + b, 0);
  let random = Math.random() * total;

  for (let i = 0; i < chances.length; i++) {
    random -= chances[i];

    if (random < 0) return i;
  }

  return chances.length - 1;
}

app.get("/api/state", (_req, res) => {
  res.json(publicState());
});

app.get("/api/admin/check", admin, (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/admin/state", admin, (_req, res) => {
  res.json(adminState());
});

// Carregar porcentagens salvas.
app.get("/api/admin/chances", admin, (_req, res) => {
  res.json({ chances });
});

// Salvar porcentagens.
app.post("/api/admin/chances", admin, async (req, res) => {
  const values = req.body?.chances;

  if (
    !Array.isArray(values) ||
    values.length !== 17 ||
    !values.every(v => Number.isFinite(v) && v >= 0) ||
    values.reduce((a, b) => a + b, 0) <= 0
  ) {
    return res.status(400).json({
      error: "Informe 17 porcentagens válidas e uma soma maior que zero."
    });
  }

  try {
    chances = values;
    await saveChances();

    res.json({
      ok: true,
      chances,
      message: "Porcentagens salvas com sucesso!"
    });
  } catch {
    res.status(500).json({
      error: "Não foi possível salvar as porcentagens."
    });
  }
});

app.post("/api/join", (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 24);

  if (!name) {
    return res.status(400).json({ error: "Digite seu nome." });
  }

  const key = name.toLocaleLowerCase("pt-BR");

  if (
    queue.some(p => p.name.toLocaleLowerCase("pt-BR") === key) ||
    current?.name.toLocaleLowerCase("pt-BR") === key
  ) {
    return res.status(409).json({
      error: "Esse nome já está participando."
    });
  }

  const previous = registrations.get(key);

  if (previous && Date.now() - previous < COOLDOWN) {
    const remaining = COOLDOWN - (Date.now() - previous);
    const hours = Math.ceil(remaining / 3600000);

    return res.status(429).json({
      error: `Você já se cadastrou. Aguarde mais ${hours} hora(s) para se cadastrar novamente.`
    });
  }

  registrations.set(key, Date.now());

  queue.push({
    id: crypto.randomUUID(),
    name,
    joinedAt: Date.now()
  });

  res.json({ ok: true, state: publicState() });
});

app.post("/api/admin/start", admin, (_req, res) => {
  if (spinning) {
    return res.status(409).json({
      error: "Já existe uma rodada em andamento."
    });
  }

  if (!queue.length) {
    return res.status(400).json({
      error: "Não há jogadores cadastrados."
    });
  }

  const player = queue.shift();
  const targetIndex = drawPrizeIndex();

  current = {
    id: player.id,
    name: player.name,
    targetIndex,
    startedAt: Date.now()
  };

  spinning = true;

  const prize = prizes[targetIndex];

  setTimeout(() => {
    if (spinning && current?.id === player.id) {
      lastResult = {
        name: player.name,
        prize,
        targetIndex,
        at: Date.now()
      };

      current = null;
      spinning = false;
    }
  }, 6500);

  res.json({ ok: true, state: adminState() });
});

app.post("/api/admin/skip", admin, (_req, res) => {
  if (!queue.length) {
    return res.status(400).json({
      error: "Não há jogadores na lista."
    });
  }

  const skipped = queue.shift();

  res.json({
    ok: true,
    skipped: skipped.name,
    state: adminState()
  });
});

app.post("/api/admin/clear", admin, (_req, res) => {
  if (spinning) {
    return res.status(409).json({
      error: "Aguarde a bolinha terminar antes de limpar."
    });
  }

  queue = [];

  res.json({ ok: true, state: adminState() });
});

app.post("/api/admin/reset", admin, (_req, res) => {
  if (spinning) {
    return res.status(409).json({
      error: "Aguarde a bolinha terminar antes de resetar."
    });
  }

  queue = [];
  lastResult = null;
  registrations.clear();

  res.json({ ok: true, state: adminState() });
});

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "admin.html"));
});

async function startServer() {
  await loadChances();

  app.listen(PORT, () => {
    console.log(`Vitorcrf1 Prêmios online na porta ${PORT}`);
  });
}

startServer();

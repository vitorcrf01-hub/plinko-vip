import express from "express";
import crypto from "node:crypto";
import path from "node:path";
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
const prizes = [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000];

function publicState() { return { queue, current, lastResult, spinning }; }
function admin(req, res, next) {
  const token = req.get("x-admin-password");
  if (!token || token !== ADMIN_PASSWORD) return res.status(401).json({ error: "Senha incorreta." });
  next();
}
app.get("/api/state", (_req, res) => res.json(publicState()));
app.post("/api/join", (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 24);
  if (!name) return res.status(400).json({ error: "Digite seu nome." });
  if (queue.some(p => p.name.toLowerCase() === name.toLowerCase()) || current?.name.toLowerCase() === name.toLowerCase())
    return res.status(409).json({ error: "Esse nome já está participando." });
  queue.push({ id: crypto.randomUUID(), name, joinedAt: Date.now() });
  res.json({ ok: true, state: publicState() });
});
app.post("/api/admin/start", admin, (_req, res) => {
  if (spinning) return res.status(409).json({ error: "Já existe uma rodada em andamento." });
  if (!queue.length) return res.status(400).json({ error: "A fila está vazia." });
  current = queue.shift();
  spinning = true;
  const player = current;
  const prize = prizes[Math.floor(Math.random() * prizes.length)];
  setTimeout(() => {
    if (spinning && current?.id === player.id) {
      lastResult = { name: player.name, prize, at: Date.now() };
      current = null;
      spinning = false;
    }
  }, 6200);
  res.json({ ok: true, state: publicState() });
});
app.post("/api/admin/skip", admin, (_req, res) => {
  if (!queue.length) return res.status(400).json({ error: "A fila está vazia." });
  const skipped = queue.shift();
  res.json({ ok: true, skipped: skipped.name, state: publicState() });
});
app.post("/api/admin/clear", admin, (_req, res) => {
  if (spinning) return res.status(409).json({ error: "Aguarde a bolinha terminar antes de limpar." });
  queue = [];
  res.json({ ok: true, state: publicState() });
});
app.get("/admin", (_req, res) => res.sendFile(path.join(PUBLIC_DIR, "admin.html")));
app.listen(PORT, () => console.log(`Plinko VIP online na porta ${PORT}`));

import express from "express";
import { pool } from "./db.ts";

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(express.json());

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "ok" });
  } catch (err) {
    console.error("Base de données inaccessible :", err);
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});

app.listen(port, (err) => {
  if (err) throw err;
  console.log(`API démarrée sur http://localhost:${port}`);
});

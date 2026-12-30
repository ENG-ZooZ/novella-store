import express from "express";
import { httpServerHandler } from "cloudflare:node";
import mysql from "mysql2/promise";

const app = express();

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "NOVELLA"
  });
});

app.get("/db-check", async (_req, res) => {
  let connection;

  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 4000),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: { minVersion: "TLSv1.2" },
      connectTimeout: 10000
    });

    const [rows] = await connection.query("SELECT 1 AS ok");

    res.json({
      status: "connected",
      database: "NOVELLA",
      test: rows[0].ok
    });
  } catch (error) {
    console.error("Database connection test failed:", error.code || error.name);

    res.status(503).json({
      status: "failed",
      code: error.code || "CONNECTION_ERROR",
      message: "Database connection test failed"
    });
  } finally {
    if (connection) {
      await connection.end().catch(() => {});
    }
  }
});

app.listen(3000);

export default httpServerHandler({ port: 3000 });

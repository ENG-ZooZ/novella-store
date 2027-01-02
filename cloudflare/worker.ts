import express from "express";
import { httpServerHandler } from "cloudflare:node";
import { Client } from "pg";

const app = express();

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "NOVELLA"
  });
});

app.get("/db-check", async (_req, res) => {
  let client: Client | undefined;

  try {
    const connectionString = process.env.DATABASE_URL;
    client = new Client(
      connectionString
        ? {
            connectionString,
            ssl: { rejectUnauthorized: false },
            connectionTimeoutMillis: 10000
          }
        : {
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT || 5432),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            ssl: { rejectUnauthorized: false },
            connectionTimeoutMillis: 10000
          }
    );
    await client.connect();

    const result = await client.query("SELECT 1 AS ok");

    res.json({
      status: "connected",
      database: "NOVELLA",
      test: result.rows[0].ok
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    console.error("Database connection test failed:", code || error);

    res.status(503).json({
      status: "failed",
      code: code || "CONNECTION_ERROR",
      message: "Database connection test failed"
    });
  } finally {
    if (client) {
      await client.end().catch(() => {});
    }
  }
});

app.listen(3000);

export default httpServerHandler({ port: 3000 });

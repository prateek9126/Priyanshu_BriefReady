import cors from "cors";
import express from "express";
import { AiAnalyzer } from "./aiAnalyzer.js";
import { AnalysisService } from "./analysisService.js";

/**
 * Create the Express application for BriefReady.
 * @param {object} [options]
 * @param {string} [options.corsOrigin]
 * @param {string} [options.openAiModel]
 * @param {number} [options.maxChars]
 * @param {number} [options.perMinute]
 * @param {AiAnalyzer} [options.ai]
 */
export function createApp(options = {}) {
  const corsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? "*";
  const openAiModel =
    options.openAiModel ?? process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const maxChars = Number(options.maxChars ?? process.env.MAX_CHARS ?? 5000);
  const perMinute = Number(
    options.perMinute ?? process.env.RATE_LIMIT_PER_MINUTE ?? 20
  );

  const service = new AnalysisService(
    options.ai !== undefined ? options.ai : AiAnalyzer.fromEnv(openAiModel)
  );

  const hits = new Map();
  let windowStart = Date.now();

  function tooMany(ip) {
    const now = Date.now();
    if (now - windowStart > 60_000) {
      hits.clear();
      windowStart = now;
    }
    const next = (hits.get(ip) ?? 0) + 1;
    hits.set(ip, next);
    return next > perMinute;
  }

  const app = express();
  app.set("trust proxy", 1);

  const originOption =
    corsOrigin === "*"
      ? "*"
      : corsOrigin
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean);

  app.use(
    "/api",
    cors({
      origin: originOption,
      methods: ["GET", "POST"],
    })
  );

  // Preserve pre-parsed bodies in serverless runtimes if stream is already drained.
  app.use((req, _res, next) => {
    if (req.body !== undefined && !req._body && req.readableEnded) {
      req._body = true;
    }
    next();
  });

  app.use(express.json());

  // Handle malformed JSON bodies cleanly with JSON error output.
  app.use((err, _req, res, next) => {
    if (err && err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }
    return next(err);
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/analyze", async (req, res, next) => {
    try {
      const rawText =
        req.body && typeof req.body.text === "string" ? req.body.text : "";
      const text = rawText.trim();
      if (!text) {
        return res.status(400).json({ error: "Please paste a project request." });
      }
      if (text.length > maxChars) {
        return res.status(400).json({
          error: `Request is too long. Limit: ${maxChars} characters.`,
        });
      }
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      if (tooMany(ip)) {
        return res
          .status(429)
          .json({ error: "Too many requests. Please wait a minute." });
      }

      // The request text is never stored or logged.
      const result = await service.analyze(text);
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  app.use((_err, _req, res, _next) => {
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}

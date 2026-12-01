import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import routes from "./routes.js";

export function createApp({ config, sessionMiddleware, ready = () => false }) {
  const app = express();
  app.disable("x-powered-by");
  if (config.production) app.set("trust proxy", 1);
  app.use(helmet({ contentSecurityPolicy: { directives: { "img-src": ["'self'", "data:", "https:"], "connect-src": ["'self'", ...(config.origin ? [config.origin] : [])] } } }));
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.setHeader("X-Request-ID", req.requestId);
    const start = Date.now();
    const requestPath = req.path;
    res.on("finish", () => console.log(JSON.stringify({ level: "info", requestId: req.requestId, method: req.method, path: requestPath, status: res.statusCode, durationMs: Date.now() - start })));
    next();
  });
  app.get("/__ping", (_req, res) => res.type("text").send("pong"));
  app.get("/health/live", (_req, res) => res.json({ status: "ok" }));
  app.get("/health/ready", (_req, res) => res.status(ready() ? 200 : 503).json({ status: ready() ? "ready" : "unavailable" }));
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    const origin = req.get("origin");
    const allowed = config.origin || `${req.protocol}://${req.get("host")}`;
    if (origin && origin !== allowed) return res.status(403).json({ message: "Origin not allowed" });
    if (!ready()) return res.status(503).json({ message: "Service unavailable" });
    next();
  });
  if (config.origin) app.use("/api", cors({ origin: config.origin, credentials: true }));
  app.use(express.json({ limit: "64kb" }));
  app.use(sessionMiddleware);
  app.use("/api/teamflow/auth/signin", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false }));
  // Express 4 does not forward rejected route promises to the error handler.
  const router = Object.fromEntries(["get", "post", "patch"].map((method) => [method, (url, handler) => app[method](url, (req, res, next) => Promise.resolve().then(() => handler(req, res)).catch(next))]));
  routes(router);
  app.use("/api", (_req, res) => res.status(404).json({ message: "API endpoint not found" }));
  const buildDir = fileURLToPath(new URL("../build/", import.meta.url));
  app.use(express.static(buildDir));
  app.get("*", (_req, res) => res.sendFile(path.join(buildDir, "index.html")));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.type === "entity.too.large" ? 413 : error instanceof SyntaxError || ["ValidationError", "CastError"].includes(error.name) ? 400 : error.code === 11000 ? 409 : 500;
    console.error(JSON.stringify({ level: "error", requestId: req.requestId, error: error.name, status }));
    res.status(status).json({ message: status === 500 ? "Could not complete this request." : status === 409 ? "Resource already exists." : "Invalid request.", requestId: req.requestId });
  });
  return app;
}

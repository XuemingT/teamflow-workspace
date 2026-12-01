import dotenv from "dotenv";
import session from "express-session";
import MongoStore from "connect-mongo";
import mongoose from "mongoose";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { readConfig } from "./config.js";
import { createApp } from "./app.js";
import { TeamFlowChannel, TeamFlowMessage, TeamFlowUser } from "./models.js";

dotenv.config({ path: new URL(".env", import.meta.url) });
const config = readConfig();
let draining = false;
const store = config.useMongo ? MongoStore.create({ mongoUrl: config.mongoUrl, ttl: 86400 }) : undefined;
store?.on("error", (error) => console.error(JSON.stringify({ level: "error", event: "session_store_error", error: error.name })));
const sessionMiddleware = session({
  name: "teamflow.sid", store, secret: config.secret, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: config.production, sameSite: "lax", maxAge: 86400000 },
});
const app = createApp({ config, sessionMiddleware, ready: () => !draining && mongoose.connection.readyState === 1 });
const server = createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 64 * 1024,
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    const allowed = config.origin || `${config.production ? "https" : "http"}://${req.headers.host}`;
    callback(null, !origin || origin === allowed);
  },
});
io.engine.use(sessionMiddleware);
io.use((socket, next) => socket.request.session?.teamFlowUserId ? next() : next(new Error("Unauthorized")));
io.on("connection", (socket) => {
  let count = 0;
  const timer = setInterval(() => { count = 0; }, 60000);
  socket.on("disconnect", () => clearInterval(timer));
  const handle = (fn) => async (payload, ack) => {
    try {
      if (++count > 120) throw new Error("Rate limit exceeded");
      await new Promise((resolve, reject) => socket.request.session.reload((error) => error ? reject(error) : resolve()));
      if (!socket.request.session.teamFlowUserId) throw new Error("Unauthorized");
      await fn(payload || {});
      if (typeof ack === "function") ack({ ok: true });
    } catch (error) {
      console.error(JSON.stringify({ level: "warn", event: "socket_request_failed", error: error.name }));
      if (typeof ack === "function") ack({ ok: false, message: "Could not complete request" });
    }
  };
  socket.on("teamflow:join", handle(async ({ channelId }) => {
    const userId = socket.request.session.teamFlowUserId;
    if (!mongoose.isValidObjectId(channelId) || !await TeamFlowChannel.exists({ _id: channelId, members: userId })) throw new Error("Invalid channel");
    await socket.join(`channel:${channelId}`);
  }));
  socket.on("teamflow:message", handle(async ({ channelId, body }) => {
    const userId = socket.request.session.teamFlowUserId;
    if (!mongoose.isValidObjectId(channelId) || typeof body !== "string" || !body.trim() || body.length > 5000 || !await TeamFlowChannel.exists({ _id: channelId, members: userId })) throw new Error("Invalid message");
    const sender = await TeamFlowUser.findById(userId).select("firstName lastName").lean();
    if (!sender) throw new Error("Unauthorized");
    const message = await TeamFlowMessage.create({ channel: channelId, sender: userId, body: body.trim() });
    io.to(`channel:${channelId}`).emit("teamflow:message", { _id: message._id, channelId, sender: { _id: userId, firstName: sender.firstName, lastName: sender.lastName }, body: message.body, createdAt: message.createdAt });
  }));
});
async function shutdown(signal) {
  if (draining) return;
  draining = true;
  console.log(JSON.stringify({ level: "info", event: "shutdown", signal }));
  const deadline = setTimeout(() => process.exit(1), 10000).unref();
  io.disconnectSockets(true);
  await new Promise((resolve) => io.close(resolve));
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  await store?.close();
  await mongoose.disconnect();
  clearTimeout(deadline);
}
process.on("SIGTERM", () => shutdown("SIGTERM").catch(() => process.exit(1)));
process.on("SIGINT", () => shutdown("SIGINT").catch(() => process.exit(1)));
try {
  if (config.useMongo) await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 10000, autoIndex: !config.production });
  server.listen(config.port, () => console.log(JSON.stringify({ level: "info", event: "listening", port: config.port })));
} catch (error) {
  console.error(JSON.stringify({ level: "error", event: "startup_failed", error: error.name }));
  process.exit(1);
}

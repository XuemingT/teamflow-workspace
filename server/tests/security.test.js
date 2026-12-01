import test from "node:test";
import assert from "node:assert/strict";
import session from "express-session";
import { createServer } from "node:http";
import { readConfig } from "../config.js";
import { hashPassword, verifyPassword } from "../passwords.js";
import { createApp } from "../app.js";
import { TeamFlowUser } from "../models.js";

test("password hashing uses unique salts and rejects invalid credentials", async () => {
  const a = await hashPassword("a strong password"), b = await hashPassword("a strong password");
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("a strong password", a), true);
  assert.equal(await verifyPassword("wrong password", a), false);
  assert.equal(await verifyPassword("plaintext", "plaintext"), false);
  assert.equal(await verifyPassword("x", "scrypt$bad$bad"), false);
});
test("production configuration fails closed", () => {
  assert.throws(() => readConfig({ NODE_ENV: "production" }));
  assert.throws(() => readConfig({ PORT: "bad" }));
  assert.throws(() => readConfig({ NODE_ENV: "production", MONGO_URL: "mongodb://localhost/db", SESSION_SECRET: "short" }));
  assert.equal(readConfig({ NODE_ENV: "production", USE_MONGO: "false", MONGO_URL: "mongodb://localhost/db", SESSION_SECRET: "s".repeat(32) }).useMongo, true);
});
test("HTTP boundary protects sessions, handles errors, and distinguishes readiness", async () => {
  let ready = true;
  const app = createApp({ config: readConfig({}), sessionMiddleware: session({ name: "teamflow.sid", secret: "test-secret", resave: false, saveUninitialized: false }), ready: () => ready });
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const original = TeamFlowUser.findOne;
  try {
    assert.equal((await fetch(`${base}/health/live`)).status, 200);
    ready = false;
    assert.equal((await fetch(`${base}/health/ready`)).status, 503);
    assert.equal((await fetch(`${base}/api/teamflow/workspace`)).status, 503);
    ready = true;
    assert.equal((await fetch(`${base}/api/missing`)).status, 404);
    assert.equal((await fetch(`${base}/api/teamflow/workspace`)).status, 401);
    const signin = (body, headers = {}) => fetch(`${base}/api/teamflow/auth/signin`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body });
    assert.equal((await signin("{}", { Origin: "https://evil.example" })).status, 403);
    assert.equal((await signin("{")).status, 400);
    assert.equal((await signin(JSON.stringify({ username: { $ne: null }, password: "x" }))).status, 400);
    TeamFlowUser.findOne = () => ({ select: () => Promise.reject(new Error("database secret")) });
    const failed = await signin(JSON.stringify({ username: "user", password: "password" }));
    assert.equal(failed.status, 500);
    assert.equal((await failed.text()).includes("database secret"), false);
    const password = await hashPassword("password");
    TeamFlowUser.findOne = () => ({ select: async () => ({ _id: "507f1f77bcf86cd799439011", password, toObject: () => ({ _id: "507f1f77bcf86cd799439011", username: "user", password }) }) });
    const success = await signin(JSON.stringify({ username: "user", password: "password" }));
    assert.equal(success.status, 200);
    assert.equal((await success.json()).password, undefined);
    assert.match(success.headers.get("set-cookie"), /teamflow.sid=.*HttpOnly/);
    assert.equal(success.headers.get("x-powered-by"), null);
    assert.equal(success.headers.get("x-content-type-options"), "nosniff");
    assert.ok(success.headers.get("x-request-id"));
  } finally {
    TeamFlowUser.findOne = original;
    await new Promise((resolve) => server.close(resolve));
  }
});

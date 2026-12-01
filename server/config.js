export function readConfig(env = process.env) {
  const production = env.NODE_ENV === "production";
  const mongoUrl = env.MONGO_URL || env.MONGO_CONNECTION_STRING;
  const port = Number(env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535");
  if (production && (!mongoUrl || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32)) {
    throw new Error("Production requires MONGO_URL and SESSION_SECRET of at least 32 characters");
  }
  if (env.USE_MONGO === "true" && !mongoUrl) throw new Error("MONGO_URL is required when USE_MONGO=true");
  return { production, mongoUrl, port, useMongo: production || env.USE_MONGO === "true", secret: env.SESSION_SECRET || "development-only-secret", origin: env.CLIENT_ORIGIN || null };
}

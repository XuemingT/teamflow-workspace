# TeamFlow server

Use Node 22. From the repository root:

```sh
npm --prefix server ci
cp server/.env.example server/.env
# Edit server/.env with your database URL and session secret.
npm run server:dev
```

The server loads `server/.env` independently of the working directory. MongoDB is required for API readiness. Development without `USE_MONGO=true` serves the UI and liveness probe but returns 503 for API requests.

## Production configuration

Set `NODE_ENV=production`, `MONGO_URL`, and a randomly generated `SESSION_SECRET` of at least 32 characters. Production always connects to MongoDB, regardless of `USE_MONGO`. Sessions persist in MongoDB with a one-day expiry. Changing the session secret invalidates existing sessions.

Express serves `../build`, `/api`, and Socket.IO on the same origin. Place it behind one trusted HTTPS reverse proxy (Caddy or equivalent); production cookies require HTTPS. Do not expose the application port to untrusted clients that can forge forwarded headers. `CLIENT_ORIGIN` is optional for a single explicitly trusted split-hosting origin. Cross-site cookie hosting requires additional cookie configuration; same-origin hosting is the supported default.

## Existing password migration

Back up MongoDB and stop the old application before the first deployment of this version. Run with the intended database configuration:

```sh
npm --prefix server run migrate:passwords
```

This idempotent script replaces existing plaintext passwords with salted scrypt hashes. It does not print passwords. The new application refuses plaintext authentication; old application versions cannot authenticate migrated users. Rollbacks therefore require a version that supports the new hashes. Review and rotate publicly documented demo credentials before exposing an existing database. `seed` is for development, resets demo credentials, and refuses production mode.

## Operations

- `GET /health/live`: process liveness, no database dependency.
- `GET /health/ready`: 200 only while MongoDB is connected and shutdown has not begun; otherwise 503.
- `SIGTERM` / `SIGINT`: disconnect sockets, stop HTTP, close session storage and MongoDB; ten-second deadline.
- JSON request logs include generated request ID, method, path, status, and duration. Bodies, cookies, and query strings are excluded.
- Sign-in limit: 30 requests per IP per 15 minutes per process. Socket events: 120 per minute per connection; messages: 5,000 characters.
- Run `npm run server:test` from the root. HTTP tests use loopback and stub models; they do not access your configured database.

Production disables automatic Mongoose index creation. Before rollout, provision indexes declared in `models.js` through a reviewed database migration; existing deployments may already have them. Configure monitoring, database backups and restore drills, log retention, and HTTPS certificate renewal for the hosting environment.

Multiple replicas require a shared rate-limit store, a Socket.IO adapter and suitable load-balancer routing. This release targets the documented single-instance deployment.

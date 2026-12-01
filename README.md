# TeamFlow Workspace

TeamFlow is a full-stack collaboration workspace for teams to plan projects, manage tasks, schedule meetings, and communicate in real time.

## Features

- Session-based authentication backed by MongoDB Atlas
- Project lifecycle management: active, completed, and archived projects
- Task management with persistent completion state and automatic project progress
- Team-scoped People directory, direct messages, and group channels
- Real-time Socket.IO chat
- Meeting invitation workflow: invite, accept/decline, Calendar update, notification
- Responsive Figma-inspired workspace UI and first-run onboarding tour

## Tech stack

React, TypeScript, Vite, Vitest, Tailwind CSS, Express, Socket.IO, MongoDB Atlas, and Mongoose.

## Local setup

Install and run the React client locally:

```bash
npm install
npm start
```

The Vite development server listens on `http://127.0.0.1:3000` and proxies `/api` and `/socket.io` to port 4000. Production output remains `build/`.

For split hosting, set `VITE_REMOTE_SERVER` at build time. The previous `REACT_APP_REMOTE_SERVER` variable remains supported as a fallback; only this specific legacy variable is exposed. Never place server secrets in frontend environment variables.

Demo account after running the development seed: `demo.manager` / `Demo!2026`

To run the full monorepo locally, configure `server/.env` as described in [server/README.md](server/README.md), then use a second terminal:

```bash
npm --prefix server install
npm run server:dev
```

## Deployment

This repository deploys as one Google Compute Engine VM. Express serves the resulting `build/` directory, `/api`, and Socket.IO from the same domain; Caddy provides HTTPS and reverse-proxies requests to the Node process.

```bash
Build the application on the VM:

npm ci && npm --prefix server ci && npm run build
```

Create `server/.env` on the VM with `NODE_ENV=production`, `USE_MONGO=true`, `MONGO_URL`, and `SESSION_SECRET`, then run `server/index.js` with PM2. No `VITE_REMOTE_SERVER` or cross-origin `CLIENT_ORIGIN` setting is required for this same-origin deployment.

## Quality checks

Use Node 22.13 or newer within Node 22 (`.nvmrc`). GitHub Actions runs the same checks:

```sh
npm run audit
npm run lint
npm run typecheck
npm run server:test
npm run test:ci
npm run build
```

The frontend uses Vite and Vitest instead of Create React App/Jest. `npm test` starts test watch mode; `npm run test:ci` runs once. The full frontend and backend dependency audits currently report zero known vulnerabilities, and CI fails on new advisories. Dependency audits do not replace application security tests.

Production startup, password migration, health probes, and operational constraints are documented in [server/README.md](server/README.md). Existing databases require the password migration before upgrading.

## Container

```sh
docker build -t teamflow .
docker run --rm --init -p 127.0.0.1:4000:4000 --env-file server/.env -e NODE_ENV=production teamflow
```

The image runs as an unprivileged user and includes a readiness probe. Supply real production environment values at runtime; environment files are excluded from the image. Terminate HTTPS at the reverse proxy.

## Remaining production work

This hardening pass addresses authentication, session persistence, HTTP errors, basic abuse protection, runtime lifecycle, and CI. Before treating the application as generally production-ready:

- Introduce consistent request schemas, role-based permissions for project administration, and tests for access across teams and projects.
- Make multi-document operations atomic (project plus membership, event plus invitations, task plus activity); add reconciliation for existing partial writes.
- Add cursor pagination and measured indexes for workspace data, comments, and chat history.
- Move mutable module-level frontend workspace state into a query/state layer, add an application error boundary, and cover core workflows with browser tests.
- Validate Mongo-backed session expiry, migration, WebSocket reconnect/revocation, reverse-proxy HTTPS, and restore procedures against a staging database. Current automated backend tests stub database calls.

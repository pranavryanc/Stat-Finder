# Production Deployment Notes

Stat Finder is ready to be deployed as two services plus PostgreSQL:

1. **Web** — the Vite/React build (`Dockerfile.web`)
2. **API** — Express + PostgreSQL (`Dockerfile.api`)
3. **Database** — hosted PostgreSQL containing the ingested NBA, NFL, and WNBA tables

## Environment variables

API:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
PORT=8787
ALLOWED_ORIGIN=https://YOUR-WEB-DOMAIN
TRUST_PROXY_HOPS=1
```

`DATABASE_URL` is required. Use a dedicated read-only database role for the request-serving API; use a separate, restricted role for ingestion and maintenance. Require TLS for hosted database connections and restrict network access to the API and approved ingestion jobs.

Set `ALLOWED_ORIGIN` to the exact browser origin, including scheme and port when applicable. Set `TRUST_PROXY_HOPS` to the exact number of trusted reverse proxies in front of the API. Keep it `0` for direct/local access. The API rate limiter uses the client IP Express derives from this setting and is process-local.

Web build:

```env
VITE_API_BASE_URL=https://YOUR-API-DOMAIN
```

If web and API are served behind the same domain/reverse proxy, `VITE_API_BASE_URL` can remain blank and `/api` can be routed to the API service.

## Local database

Copy `.env.example` to `.env`, replace the example password with a strong local password, and use the same password in `DATABASE_URL` and `POSTGRES_PASSWORD`. Docker Compose binds PostgreSQL to `127.0.0.1` only.

## Health check

Configure the API host to check:

```text
GET /api/health
```

A healthy response confirms both the API process and PostgreSQL connection.

## Build commands without Docker

```bash
npm install
npm run build:all
npm run start:api
```

The static web build is written to `dist/`; the compiled API is written to `dist-server/`.

## Database

Do not run the historical ingestion pipeline inside a request-serving web container. Load or restore PostgreSQL separately, then point `DATABASE_URL` at that hosted database. Before publishing, open **Data QA** in the app and review any integrity flags.

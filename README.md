# Pulse API

Pulse is a NestJS REST API for building forms, collecting responses, and running analysis. It uses Prisma 7 with PostgreSQL, exposes interactive API documentation through Swagger, and includes a FastAPI ML service skeleton under `src/model`.

This README focuses on getting the project running locally. Two setups are supported and documented equally:

- [Fully Dockerized](#option-1-fully-dockerized) — the API and database both run in Docker.
- [Host app with Dockerized Postgres](#option-2-host-app-with-dockerized-postgres) — the database runs in Docker while NestJS runs on your machine.

## Prerequisites

- **Node.js 24+** and **npm** (the Docker images use Node 24).
- **Docker Engine** with the Compose plugin (`docker compose`) for either local setup.
- Ports **3000** (API) and **5432** (Postgres) available, or change them in `.env`.

## Quick start

Both options start by creating your local environment file:

```bash
cp .env.example .env
```

The defaults use database `pulse` with user/password `pulse`/`pulse`. You can change these in `.env`, but keep `DATABASE_URL` and the `POSTGRES_*` values in sync.

### Option 1: Fully Dockerized

Start the database and the API with hot reload enabled:

```bash
docker compose up --build
```

On startup, the `app` container applies committed migrations and then runs `npm run start:dev`. Seed the demo data once the stack is healthy:

```bash
docker compose exec app npm run db:seed
```

Open:

- API root: <http://localhost:3000>
- Health check: <http://localhost:3000/api/v1/health>
- Database health: <http://localhost:3000/api/v1/health/db>
- Swagger UI: <http://localhost:3000/api>

Source changes on the host are picked up through the bind mount. Changes to `package.json` or the `Dockerfile` require a rebuild with `docker compose up --build`.

### Option 2: Host app with Dockerized Postgres

Run only the database in Docker:

```bash
docker compose up -d db
```

Then install dependencies and prepare the database from the host:

```bash
npm install
npm run db:setup
```

`db:setup` generates the Prisma client, applies migrations, and seeds demo data. Start the API in watch mode:

```bash
npm run start:dev
```

The app is available at the same URLs listed above.

> **Database hostname:** host-run tools connect through `localhost:5432`. Compose overrides `DATABASE_URL` inside the `app` container to use the `db` service hostname instead.

### Using an existing PostgreSQL database

If you already have PostgreSQL running locally, create a database and point `DATABASE_URL` at it in `.env`:

```text
DATABASE_URL=postgresql://<user>:<password>@localhost:5432/<database>
```

Then run:

```bash
npm install
npm run db:setup
npm run start:dev
```

## Environment variables

Copy `.env.example` to `.env`. The file is not committed; `.env.example` is the template.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Host port exposed by the API |
| `NODE_ENV` | `development` | Runtime environment |
| `DATABASE_URL` | `postgresql://pulse:pulse@localhost:5432/pulse` | Connection string used by host-run tools and the app |
| `JWT_SECRET` | `change-me-in-production` | Secret used to sign and verify access tokens |
| `JWT_EXPIRES_IN` | `3600` | Access-token lifetime in seconds |
| `POSTGRES_USER` | `pulse` | Database user created by the `db` service |
| `POSTGRES_PASSWORD` | `pulse` | Database password |
| `POSTGRES_DB` | `pulse` | Database name |
| `POSTGRES_PORT` | `5432` | Host port for Postgres |

Compose reads these values for variable interpolation. Inside the `app` container, `DATABASE_URL` is always rebuilt to point at the `db` service:

```text
postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@db:5432/<POSTGRES_DB>
```

## Available scripts

| Command | Description |
| --- | --- |
| `npm run start` | Start the app once |
| `npm run start:dev` | Start with file watching and hot reload |
| `npm run start:debug` | Start in watch mode with the debugger enabled |
| `npm run build` | Compile the app to `dist/` |
| `npm run start:prod` | Run the compiled app from `dist/` |
| `npm run lint` | Lint `src/` and `test/` with oxlint |
| `npm run format` | Format TypeScript with Prettier |
| `npm test` | Run unit tests |
| `npm run test:watch` | Run unit tests in watch mode |
| `npm run test:cov` | Run unit tests with coverage |
| `npm run test:e2e` | Run end-to-end tests |
| `npm run db:seed` | Compile and run the seed script |
| `npm run db:setup` | Generate the Prisma client, apply migrations, then seed |
| `npm run prisma:generate` | Generate the Prisma client |
| `npm run prisma:validate` | Validate `prisma/schema.prisma` |
| `npm run prisma:format` | Format `prisma/schema.prisma` |
| `npm run prisma:migrate` | Create and apply a migration in development |
| `npm run prisma:deploy` | Apply committed migrations |
| `npm run prisma:studio` | Open Prisma Studio |

## Database workflow

The Prisma schema lives in `prisma/schema.prisma`. Prisma 7 reads its configuration from `prisma7.config.ts`, which loads `.env` automatically.

First-time setup:

```bash
npm install
npm run db:setup
```

After changing the schema, create and apply a migration:

```bash
npm run prisma:migrate -- --name add_my_change
```

This also regenerates the Prisma client. Commit the generated migration files under `prisma/migrations/`.

Other useful commands:

```bash
# Regenerate the client after pulling schema changes
npm run prisma:generate

# Apply existing migrations without creating a new one
npm run prisma:deploy

# Browse and edit data
npm run prisma:studio

# Validate the schema
npm run prisma:validate
```

The generated client is written to `src/generated/prisma` and is **not committed**. Run `npm run prisma:generate` after a fresh clone, after pulling schema changes, or whenever the client appears stale.

To wipe local data and start over:

```bash
# Host database: reset the schema and re-run seeds
npx prisma migrate reset
npm run db:seed

# Docker database: remove the volume, then start again
docker compose down -v
docker compose up --build
```

## Seed data

`npm run db:seed` populates the database with demo users, forms, questions, responses, and an analysis record. It is safe to re-run: seeded forms and responses are replaced, and demo users are kept up to date. See [`src/seed.ts`](src/seed.ts) for the exact data.

All demo users use the password `Password123!`. Demo accounts:

| Email | Role |
| --- | --- |
| `admin@pulse.dev` | `ADMIN` |
| `creator@pulse.dev` | `CREATOR` |
| `jordan@pulse.dev` | `CREATOR` |
| `riley@pulse.dev` | `RESPONDENT` |
| `sam@pulse.dev` | `RESPONDENT` |
| `taylor@pulse.dev` | `RESPONDENT` |

## API endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Welcome message |
| `GET` | `/api/v1/health` | Application uptime and status |
| `GET` | `/api/v1/health/db` | Verifies the database connection |
| `POST` | `/api/v1/auth/login` | Exchange email and password for a JWT |
| `GET` | `/api/v1/auth/me` | Current authenticated user |
| `POST` | `/api/v1/users` | Create a user (`ADMIN` only) |
| `GET` | `/api/v1/users` | List users with pagination (`ADMIN` only) |
| `GET` | `/api` | Swagger UI |
| `GET` | `/api-json` | OpenAPI document |

Authentication is enforced globally. Routes are protected by default; only handlers marked with `@Public()` (the root and health endpoints plus `POST /api/v1/auth/login`) are open. Role-restricted handlers use `@Roles(...)` with the `ADMIN`, `CREATOR`, or `RESPONDENT` roles internally. API requests and responses use lowercase role names: `admin`, `creator`, and `respondent`. There is no public signup: an `ADMIN` creates users through `POST /api/v1/users`, or users are created by the seed script.

Log in and call a protected endpoint:

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@pulse.dev","password":"Password123!"}' \
  | jq -r .data.access_token)

curl http://localhost:3000/api/v1/auth/me \
  -H "Authorization: Bearer $TOKEN"
```

Swagger exposes the same flow through the **Authorize** button using a bearer token.

### Response envelope

Every response, including the root and health endpoints, uses the same envelope. Successful responses include the HTTP status code and a message. The message defaults to the HTTP status text and can be overridden per route with `@ResponseMessage(...)`. Envelope fields use camelCase; endpoint data fields use snake_case.

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Login successful",
  "data": {}
}
```

Errors keep the HTTP status code and include a stable `error` label. Validation errors add a `details` array with the field-level messages.

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request",
  "details": ["email must be an email"]
}
```

The success and error schemas are documented in Swagger. Unexpected server errors are logged and returned as a generic `500` response without leaking internal details.

The remaining feature modules (`forms`, `questions`, `responses`, `exports`, `projects`, `analysis`) are placeholders. Add controllers and services there as the API is built out.

## Project structure

```text
prisma/
  schema.prisma          # Database models
  migrations/            # Committed migration history
src/
  main.ts                # Bootstrap and Swagger setup
  app.module.ts          # Root module
  app.controller.ts      # Root, health, and database health endpoints
  common/                # Response envelope, filters, decorators, and DTOs
  prisma/                # Global Prisma module and service
  auth/                  # JWT login, strategy, guards, and decorators
  users/                 # ADMIN-only user management
  forms/
  questions/
  responses/
  exports/
  projects/
  analysis/
  seed.ts                # Demo data seed script
  model/                 # FastAPI ML service skeleton
test/                    # End-to-end tests
```

## Testing

```bash
# Unit tests
npm test

# Watch mode
npm run test:watch

# Coverage
npm run test:cov

# End-to-end tests
npm run test:e2e
```

Make sure `.env` exists before running the app or tests that boot `AppModule`.

## Docker

The project includes a multi-stage `Dockerfile` and a `docker-compose.yml` for local development.

| Service | Purpose | Image / target |
| --- | --- | --- |
| `db` | PostgreSQL 16 | `postgres:16-alpine` |
| `app` | Development server with hot reload | `builder` stage |

### Development commands

```bash
# Start in the foreground and rebuild
docker compose up --build

# Start in the background
docker compose up -d --build

# Follow application logs
docker compose logs -f app

# Open a shell in the app container
docker compose exec app sh

# Seed demo data
docker compose exec app npm run db:seed

# Create a migration after changing the schema
docker compose exec app npm run prisma:migrate -- --name add_my_change

# Regenerate the Prisma client
docker compose exec app npm run prisma:generate

# Run tests inside the container
docker compose exec app npm test

# Stop the stack, keeping database data
docker compose down

# Stop the stack and delete all local database data
docker compose down -v
```

Migrations created inside the container are written to the host through the bind mount, so they can be committed normally.

### Production image

Build the production image with:

```bash
docker build --target production -t pulse-server:prod .
```

The production image installs only production dependencies, copies the compiled `dist/` output, and runs as a non-root user. It does not include the Prisma CLI and does not run migrations automatically.

To smoke-test it against a reachable database:

```bash
docker run --rm -p 3000:3000 \
  --env-file .env \
  -e DATABASE_URL=postgresql://user:password@host:5432/dbname \
  pulse-server:prod
```

Migrations must be applied before deploying a new image, from CI or your platform's release command:

```bash
npm ci
npx prisma migrate deploy
```

Run this with the production `DATABASE_URL` set. Keep migrations backward-compatible while old and new instances overlap.

## ML service

The FastAPI skeleton for the Pulse ML service lives in [`src/model/`](src/model/README.md). It is separate from the NestJS API and is not started by `docker compose`.

### Connecting the API to the ML service

Set `ML_SERVICE_URL` (for example `http://localhost:8000`) to switch on AI analysis. Without it, `GET /forms/:formId/analysis` returns `{ enabled: false, analysis: null }` and the frontend shows that AI summaries are off.

- `POST /forms/:formId/analysis` (owner or admin) sends the text of short- and long-text answers to the ML service and saves the result in the `analysis` table. Email fields and respondent details are never sent.
- `GET /forms/:formId/analysis` returns the latest saved result, with `stale: true` once the response count has changed.
- Each question gets sentiment counts (from `/predict/batch`), a grounded summary (`/summarize`), themes (`/themes`) and up to 10 strongly negative answers (score of at least 0.85).
- Up to the latest 1000 answers per question are analysed; summaries and themes use the latest 250. For local testing without model weights, start the ML service with `MOCK_MODE=1`.

## Troubleshooting

- **`.env` is missing:** copy it with `cp .env.example .env`. Compose and Prisma both read it.
- **Port already in use:** change `PORT` or `POSTGRES_PORT` in `.env`, then recreate the stack with `docker compose up -d --force-recreate`.
- **Host app cannot connect to the database:** confirm `docker compose ps` shows `db` as healthy, and that `DATABASE_URL` uses `localhost`, not `db`.
- **Database name mismatch:** Postgres only creates `POSTGRES_DB` when the data volume is first initialized. If you change it later, run `docker compose down -v` (deletes local data) or create the database manually.
- **Prisma client is stale or missing:** run `npm run prisma:generate` on the host, or `docker compose exec app npm run prisma:generate` in Docker.
- **Schema is out of date:** run `npm run prisma:deploy` (host) or `docker compose exec app npx prisma migrate deploy` (Docker).
- **Dependencies changed:** run `npm install` on the host, or rebuild with `docker compose up --build`.
- **Start from a clean database:** run `docker compose down -v` and start the stack again.

## License

<<<<<<< HEAD
Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).


# pulse-server

## Pulse Server (ML Service) — Model Card & Limits

FastAPI microservice providing sentiment analysis and grounded extractive summarization for pilot and event feedback.


## 1. Model Card

### Sentiment Analysis Model
* **Model ID:** `cardiffnlp/twitter-roberta-base-sentiment-latest`
* **Architecture & Training:** RoBERTa-base pretrained on ~124M English tweets and fine-tuned on the TweetEval sentiment benchmark (`negative`, `neutral`, `positive`).
* **License:** CC-BY-4.0
* **Accuracy & Benchmark Performance:**
  * Achieves **~72%–73% macro-F1 / accuracy** on the public `tweet_eval` sentiment benchmark and **~78%–80% accuracy** on internal 100-sample project evaluation sets (`evaluation_100.csv`), outperforming VADER and TF-IDF + Logistic Regression baselines.
  * Meets the **less than 10s SLA for 200 items** on CPU (~8.18s measured using `torch.inference_mode()` and chunked batch inference).

### Grounded Summarization Engine
* **Method:** Extractive TF-IDF sentence ranking (`scikit-learn` `TfidfVectorizer` + sentence splitting in `src/model/summarizer.py`).
* **Grounding Guarantee:** 100% extractive—every highlight is copied verbatim from submitted non-blank inputs with deduplication and zero invented content.


## 2. Known Limits & Constraints

* **Language Scope:** Optimized for **English** text only; non-English, heavy pidgin/slang, or code-switched inputs may produce lower-confidence or inaccurate labels.

* **Token Truncation:** Inputs exceeding **512 tokens** (or the configured tokenizer max length) are truncated by the RoBERTa tokenizer, so sentiment at the end of very long responses can be missed.

* **Mixed-Clause & Sarcastic Text:** Sentences combining praise and complaints (e.g., *"Great slides, but audio cut out"*) or sarcasm often yield lower confidence scores (~0.50–0.60) or lean toward one dominant polarity.

* **Factual / Unemotional Complaints:** Matter-of-fact issue reports without strong emotional words (e.g., *"Audio cut out briefly"*) may be classified as `neutral` rather than `negative`.

* **Request & Batch Size Caps:**
  * `POST /predict/batch`: `1` to `250` texts per request (returns `422` outside this range).
  * `POST /summarize`: `1` to `250` texts per request; `max_sentences` must be `1` to `10` (default `3`; returns `422` otherwise).

* **Extractive Summary Limits:** Because summarization is strictly extractive, it cannot paraphrase, merge clauses, or synthesize themes not explicitly stated in a single input sentence, and relies on punctuation or newlines for sentence splitting.
* **Cold-Start Weight Download:** First run in live mode downloads ~500 MB of model weights from Hugging Face unless already cached locally.


## 3. API Endpoints

| Method | Endpoint | Purpose | Success | Validation Error |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Service health check (`{"status": "Okay"}`) | `200` | — |
| `POST` | `/predict` | Single-text sentiment (`{"text": "..."}`) | `200` | `422` |
| `POST` | `/predict/batch` | Batch sentiment (`{"texts": [...]}` up to 250 items) | `200` | `422` |
| `POST` | `/summarize` | Grounded extractive summary (`{"texts": [...], "max_sentences": 3}`) | `200` | `422` |


## 4. How to Run Locally
### Run & Update (`pulse-server`)
* **Start (live mode):**
  ```powershell
  uvicorn pulse:app --app-dir src/model --reload
### Setup Virtual Environment
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
=======
This project is private and unlicensed.
>>>>>>> origin/dev

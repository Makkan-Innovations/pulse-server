<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Database (Prisma) setup

```bash
# Install dependencies.
$ npm install

# Format the schema
npx prisma format

# Validate the schema
npx prisma validate

# Generate Prisma Client
npx prisma generate

# Create and apply the initial migration during development.
$ npx prisma migrate dev --name init

# Seed the database with demo users, forms, and responses.
$ npx prisma db seed

# Open the database browser.
$ npx prisma studio

```

### Seed data

`npx prisma db seed` (or `npm run db:seed`) creates the following demo accounts:

| Email | Role |
| --- | --- |
| `admin@pulse.dev` | `ADMIN` |
| `creator@pulse.dev` | `CREATOR` |
| `jordan@pulse.dev` | `CREATOR` |
| `riley@pulse.dev` | `RESPONDENT` |
| `sam@pulse.dev` | `RESPONDENT` |
| `taylor@pulse.dev` | `RESPONDENT` |

It also creates three forms (customer feedback, job application, and team offsite poll) with questions and sample responses. Re-running the seed replaces the seeded forms and their responses while keeping the demo users up to date.

## Docker

The project includes a multi-stage `Dockerfile` and a `docker-compose.yml` for running the application and a Postgres database locally.

### Prerequisites

- Docker Engine with the Compose plugin (`docker compose`)
- A local `.env` file (start from the example):

```bash
$ cp .env.example .env
```

### Services

| Service | Purpose | Image target |
| --- | --- | --- |
| `db` | Postgres 16 database | `postgres:16-alpine` |
| `app` | Development server with hot reload | `builder` |

### Configuration

Compose reads `.env` for variable interpolation. These values are used:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Host port for the app |
| `POSTGRES_PORT` | `5432` | Host port for Postgres |
| `POSTGRES_USER` | `pulse` | Database user |
| `POSTGRES_PASSWORD` | `pulse` | Database password |
| `POSTGRES_DB` | `pulse` | Database name |

Inside containers, `DATABASE_URL` is set automatically to the `db` service:

```text
postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@db:5432/<POSTGRES_DB>
```

The `DATABASE_URL` in `.env` is only used when running tools on the host (for example, `npx prisma studio`); it is overridden inside Compose.

### Development

Build and start the app and database:

```bash
$ docker compose up --build
```

The development service:

- uses the `builder` stage, so dev dependencies and the Prisma CLI are available
- applies existing migrations with `prisma migrate deploy` before starting Nest
- watches for file changes through the bind mount
- serves the API at `http://localhost:3000`
- serves Swagger at `http://localhost:3000/api`

Useful commands:

```bash
# Run in the background
$ docker compose up -d --build

# Follow application logs
$ docker compose logs -f app

# Open a shell in the app container
$ docker compose exec app sh

# Apply existing migrations manually
$ docker compose exec app npx prisma migrate deploy

# Create a new migration after changing prisma/schema.prisma
$ docker compose exec app npx prisma migrate dev --name <migration-name>

# Regenerate the Prisma client
$ docker compose exec app npx prisma generate

# Run the test suite
$ docker compose exec app npm test
```

Migrations created in the container are written to the host through the bind mount, so they can be committed normally.

Stop the stack:

```bash
# Keep the database volume
$ docker compose down

# Remove containers and the database volume (deletes all local data)
$ docker compose down -v
```

### Production image

The production image is the deployment artifact. Build it with:

```bash
$ docker build --target production -t pulse-server:prod .
```

It installs only production dependencies, copies the compiled `dist` output, and runs as a non-root user. It does not include the Prisma CLI and does not run migrations automatically.

To smoke-test the production image locally against a reachable database:

```bash
$ docker run --rm -p 3000:3000 \
    --env-file .env \
    -e DATABASE_URL=postgresql://user:password@host:5432/dbname \
    pulse-server:prod
```

Replace `DATABASE_URL` with a connection string that is reachable from the container.

### Migrations in deployment

Apply migrations before rolling out a new image, from CI or your platform's release command:

```bash
$ npm ci
$ npx prisma migrate deploy
```

Run this with the production `DATABASE_URL` set. It uses the committed files in `prisma/migrations`. Because the production image does not contain the Prisma CLI, migrations must run outside the running application container. Run them before the new version starts and keep migrations backward-compatible while old and new instances overlap.

### How the image is built

The `Dockerfile` has two stages:

1. **`builder`** installs all dependencies, copies `src` and the Prisma files, runs `prisma generate`, and then runs `npm run build`. Generation must happen before the build because `PrismaService` imports the generated client from `src/generated/prisma`.
2. **`production`** installs only production dependencies and copies the compiled `dist` directory from the builder. The generated Prisma client is already compiled into `dist/generated/prisma`.

`src/generated/prisma` is excluded in `.dockerignore` so the client is always generated fresh inside the image instead of being copied from the host.

### Common issues

- **Port already in use**: change `PORT` or `POSTGRES_PORT` in `.env`, then recreate the stack with `docker compose up -d --force-recreate`.
- **Dependencies changed**: rebuild the image with `docker compose up --build`.
- **Prisma client is stale**: run `docker compose exec app npx prisma generate`, or recreate the app container.
- **Database schema is out of date**: run `docker compose exec app npx prisma migrate deploy`.
- **Start from a clean database**: run `docker compose down -v` and start the stack again.
- **`.env` missing**: Compose fails because services reference it with `env_file`; copy `.env.example` to `.env`.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observer](https://observer.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

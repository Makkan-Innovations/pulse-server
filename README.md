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
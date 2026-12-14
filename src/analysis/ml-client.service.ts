import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type Sentiment = 'positive' | 'neutral' | 'negative';

export type SentimentPrediction = {
  sentiment: Sentiment;
  score: number;
};

export type SummaryResult = {
  summary: string;
  highlights: string[];
  mode: 'live' | 'mock';
};

export type Theme = {
  label: string;
  count: number;
  answers: string[];
};

/** The ML service accepts at most this many texts per request. */
export const ML_BATCH_LIMIT = 250;

const DEFAULT_TIMEOUT_MS = 60_000;

// Thin client for the FastAPI ML service in src/model (pulse.py).
@Injectable()
export class MlClientService {
  private readonly logger = new Logger(MlClientService.name);

  constructor(private readonly config: ConfigService) {}

  /** False when ML_SERVICE_URL is not set: analysis is switched off. */
  isEnabled(): boolean {
    return Boolean(this.baseUrl());
  }

  async predictBatch(texts: string[]): Promise<SentimentPrediction[]> {
    const results: SentimentPrediction[] = [];
    for (let index = 0; index < texts.length; index += ML_BATCH_LIMIT) {
      const chunk = texts.slice(index, index + ML_BATCH_LIMIT);
      const body = await this.post<{ results: unknown[] }>('/predict/batch', { texts: chunk });
      if (!Array.isArray(body.results) || body.results.length !== chunk.length) {
        throw this.invalidResponse('/predict/batch');
      }
      results.push(...body.results.map((item) => this.toPrediction(item)));
    }
    return results;
  }

  async summarize(texts: string[], maxSentences = 3): Promise<SummaryResult> {
    const body = await this.post<{ summary?: unknown; highlights?: unknown; mode?: unknown }>(
      '/summarize',
      { texts: texts.slice(-ML_BATCH_LIMIT), max_sentences: maxSentences },
    );
    if (typeof body.summary !== 'string' || !this.isStringArray(body.highlights)) {
      throw this.invalidResponse('/summarize');
    }
    return {
      summary: body.summary,
      highlights: body.highlights,
      mode: body.mode === 'mock' ? 'mock' : 'live',
    };
  }

  async themes(texts: string[], maxThemes = 5): Promise<Theme[]> {
    const body = await this.post<{ themes?: unknown }>('/themes', {
      texts: texts.slice(-ML_BATCH_LIMIT),
      max_themes: maxThemes,
    });
    if (!Array.isArray(body.themes)) throw this.invalidResponse('/themes');
    return body.themes.map((theme) => {
      const value = theme as Record<string, unknown>;
      if (
        typeof value?.label !== 'string' ||
        typeof value.count !== 'number' ||
        !this.isStringArray(value.answers)
      ) {
        throw this.invalidResponse('/themes');
      }
      return { label: value.label, count: value.count, answers: value.answers };
    });
  }

  private async post<T>(path: string, payload: unknown): Promise<T> {
    const baseUrl = this.baseUrl();
    if (!baseUrl) {
      throw new BadGatewayException('The analysis service is not configured');
    }

    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.timeoutMs()),
      });
    } catch (error) {
      // Log only the path and error name: the payload holds respondents' answers.
      this.logger.error(`ML request failed path=${path} error=${(error as Error).name}`);
      throw new BadGatewayException('The analysis service could not be reached');
    }

    if (!response.ok) {
      this.logger.error(`ML request failed path=${path} status=${response.status}`);
      throw new BadGatewayException('The analysis service returned an error');
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw this.invalidResponse(path);
    }
  }

  private toPrediction(item: unknown): SentimentPrediction {
    const value = item as Record<string, unknown>;
    const sentiment = value?.sentiment;
    if (
      (sentiment !== 'positive' && sentiment !== 'neutral' && sentiment !== 'negative') ||
      typeof value.score !== 'number'
    ) {
      throw this.invalidResponse('/predict/batch');
    }
    return { sentiment, score: value.score };
  }

  private isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === 'string');
  }

  private invalidResponse(path: string) {
    this.logger.error(`ML response was not in the expected shape path=${path}`);
    return new BadGatewayException('The analysis service returned an unexpected response');
  }

  private baseUrl(): string | undefined {
    return this.config.get<string>('ML_SERVICE_URL')?.trim().replace(/\/+$/, '') || undefined;
  }

  private timeoutMs(): number {
    const value = Number(this.config.get<string>('ML_SERVICE_TIMEOUT_MS'));
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT_MS;
  }
}

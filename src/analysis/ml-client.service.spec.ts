import { BadGatewayException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MlClientService } from './ml-client.service';

describe('MlClientService', () => {
  const config = (values: Record<string, string | undefined>) =>
    ({ get: (key: string) => values[key] }) as unknown as ConfigService;
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterAll(() => {
    global.fetch = originalFetch;
  });

  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

  it('is disabled without ML_SERVICE_URL', () => {
    expect(new MlClientService(config({})).isEnabled()).toBe(false);
    expect(new MlClientService(config({ ML_SERVICE_URL: '  ' })).isEnabled()).toBe(false);
  });

  it('splits sentiment requests into batches of 250', async () => {
    const client = new MlClientService(config({ ML_SERVICE_URL: 'http://ml:8000/' }));
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      const { texts } = JSON.parse(init.body as string) as { texts: string[] };
      return ok({ results: texts.map(() => ({ sentiment: 'positive', score: 0.9 })) });
    });

    const results = await client.predictBatch(Array.from({ length: 260 }, (_, i) => `t${i}`));

    expect(results).toHaveLength(260);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('http://ml:8000/predict/batch');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).texts).toHaveLength(10);
  });

  it('turns ML errors and bad shapes into 502s', async () => {
    const client = new MlClientService(config({ ML_SERVICE_URL: 'http://ml:8000' }));

    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    await expect(client.summarize(['a'])).rejects.toBeInstanceOf(BadGatewayException);

    fetchMock.mockResolvedValueOnce(ok({ results: [{ sentiment: 'angry', score: 1 }] }));
    await expect(client.predictBatch(['a'])).rejects.toBeInstanceOf(BadGatewayException);

    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(client.themes(['a'])).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('sends only the latest 250 texts to summarize', async () => {
    const client = new MlClientService(config({ ML_SERVICE_URL: 'http://ml:8000' }));
    fetchMock.mockResolvedValue(ok({ summary: 's', highlights: ['s'], mode: 'mock' }));

    const result = await client.summarize(Array.from({ length: 300 }, (_, i) => `t${i}`));

    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).texts as string[];
    expect(sent).toHaveLength(250);
    expect(sent[249]).toBe('t299');
    expect(result.mode).toBe('mock');
  });
});

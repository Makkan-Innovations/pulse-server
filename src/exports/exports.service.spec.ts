import { PrismaService } from '../prisma/prisma.service';
import { ExportsService } from './exports.service';

describe('ExportsService', () => {
  const prisma = {
    form: { findFirst: jest.fn() },
    response: { findMany: jest.fn() },
  };
  const service = new ExportsService(prisma as unknown as PrismaService);
  const ownerId = '00000000-0000-4000-8000-000000000002';
  const questions = [
    { id: 'q1', label: 'Rating' },
    { id: 'q2', label: 'Attachment' },
  ];
  const response = {
    id: 'r1',
    submittedAt: new Date('2026-12-01T09:00:00.000Z'),
    respondent: { name: 'Ava', email: 'ava@pulse.dev' },
    answers: [
      { questionId: 'q1', value: 4 },
      { questionId: 'q2', value: [{ name: 'cv.pdf', url: 'https://files/cv.pdf', size: 1 }] },
    ],
  };

  const collect = async (rows: AsyncGenerator<unknown[]>) => {
    const result: unknown[][] = [];
    for await (const row of rows) result.push(row);
    return result;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.response.findMany.mockResolvedValue([response]);
  });

  it('includes submission time and respondent on non-anonymous forms', async () => {
    prisma.form.findFirst.mockResolvedValue({ id: 'f1', ownerId, settings: {}, questions });

    const data = await service.getExportData('f1', ownerId, false);

    expect(data.headers).toEqual([
      'Submitted at', 'Respondent name', 'Respondent email', 'Rating', 'Attachment',
    ]);
    expect(await collect(data.rows)).toEqual([[
      '2026-12-01T09:00:00.000Z', 'Ava', 'ava@pulse.dev', 4, 'cv.pdf (https://files/cv.pdf)',
    ]]);
    expect(prisma.response.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
    }));
  });

  it('never exports respondent details on anonymous forms', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: 'f1', ownerId, settings: { allowAnonymous: true }, questions,
    });

    const data = await service.getExportData('f1', ownerId, false);
    const rows = await collect(data.rows);

    expect(data.headers).toEqual(['Submitted at', 'Rating', 'Attachment']);
    expect(rows[0]).toHaveLength(3);
    expect(rows[0]).not.toContain('ava@pulse.dev');
    expect(prisma.response.findMany).toHaveBeenCalledWith(expect.objectContaining({
      include: { answers: true },
    }));
  });
});

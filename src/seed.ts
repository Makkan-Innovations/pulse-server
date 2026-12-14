import 'dotenv/config';
import * as argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  FormStatus,
  FormType,
  Prisma,
  PrismaClient,
  QuestionType,
  Role,
} from './generated/prisma/client';

const DEMO_PASSWORD = 'Password123!';

const seedUuid = (value: number): string =>
  `00000000-0000-4000-8000-${value.toString().padStart(12, '0')}`;

type SeedUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

type SeedQuestion = {
  type: QuestionType;
  label: string;
  helpText?: string;
  required?: boolean;
  config?: Prisma.InputJsonValue;
};

type SeedForm = {
  id: string;
  ownerEmail: string;
  title: string;
  description: string;
  type: FormType;
  status: FormStatus;
  settings: Prisma.InputJsonValue;
  questions: SeedQuestion[];
};

type SeedResponse = {
  formId: string;
  respondentEmail: string | null;
  answers: { position: number; value: Prisma.InputJsonValue }[];
};

const users: SeedUser[] = [
  {
    id: seedUuid(1),
    name: 'Amina Admin',
    email: 'admin@pulse.dev',
    role: Role.ADMIN,
  },
  {
    id: seedUuid(2),
    name: 'Casey Creator',
    email: 'creator@pulse.dev',
    role: Role.CREATOR,
  },
  {
    id: seedUuid(3),
    name: 'Jordan Creator',
    email: 'jordan@pulse.dev',
    role: Role.CREATOR,
  },
  {
    id: seedUuid(4),
    name: 'Riley Respondent',
    email: 'riley@pulse.dev',
    role: Role.RESPONDENT,
  },
  {
    id: seedUuid(5),
    name: 'Sam Respondent',
    email: 'sam@pulse.dev',
    role: Role.RESPONDENT,
  },
  {
    id: seedUuid(6),
    name: 'Taylor Respondent',
    email: 'taylor@pulse.dev',
    role: Role.RESPONDENT,
  },
];

const forms: SeedForm[] = [
  {
    id: seedUuid(101),
    ownerEmail: 'creator@pulse.dev',
    title: 'Customer Feedback Survey',
    description:
      'Tell us how we are doing so we can keep improving the product.',
    type: FormType.FEEDBACK,
    status: FormStatus.PUBLISHED,
    settings: {
      allowAnonymous: true,
      thankYouMessage: 'Thanks for taking the time to share your feedback!',
    },
    questions: [
      {
        type: QuestionType.SHORT_TEXT,
        label: 'What is your name?',
        required: true,
      },
      {
        type: QuestionType.RATING,
        label: 'How satisfied are you with our product?',
        required: true,
        config: { min: 1, max: 5 },
      },
      {
        type: QuestionType.MULTIPLE_CHOICE,
        label: 'How did you hear about us?',
        required: true,
        config: {
          options: [
            'Search engine',
            'Social media',
            'Friend or colleague',
            'Other',
          ],
          allowMultiple: false,
        },
      },
      {
        type: QuestionType.LONG_TEXT,
        label: 'What could we do better?',
        helpText: 'Be as specific as you like.',
      },
    ],
  },
  {
    id: seedUuid(102),
    ownerEmail: 'creator@pulse.dev',
    title: 'Job Application',
    description: 'Apply to join the Makkan team.',
    type: FormType.APPLICATION,
    status: FormStatus.PUBLISHED,
    settings: {
      allowAnonymous: false,
      thankYouMessage: 'Thanks for applying! We will be in touch soon.',
    },
    questions: [
      {
        type: QuestionType.SHORT_TEXT,
        label: 'Full name',
        required: true,
      },
      {
        type: QuestionType.SHORT_TEXT,
        label: 'Email address',
        required: true,
      },
      {
        type: QuestionType.LONG_TEXT,
        label: 'Why do you want to join Makkan?',
        required: true,
      },
      {
        type: QuestionType.FILE_UPLOAD,
        label: 'Upload your CV',
        helpText: 'PDF, DOC, or DOCX up to 10 MB.',
        required: true,
        config: { maxSizeMb: 10, allowedTypes: ['pdf', 'doc', 'docx'] },
      },
    ],
  },
  {
    id: seedUuid(103),
    ownerEmail: 'jordan@pulse.dev',
    title: 'Team Offsite Poll',
    description: 'Help us pick the best dates and review the last offsite.',
    type: FormType.POLL,
    status: FormStatus.DRAFT,
    settings: {
      allowAnonymous: false,
      thankYouMessage: 'Your vote has been recorded.',
    },
    questions: [
      {
        type: QuestionType.MULTIPLE_CHOICE,
        label: 'Which month works best for the offsite?',
        required: true,
        config: {
          options: ['March', 'April', 'May'],
          allowMultiple: false,
        },
      },
      {
        type: QuestionType.RATING,
        label: 'How would you rate the last offsite?',
        required: true,
        config: { min: 1, max: 5 },
      },
    ],
  },
];

const responses: SeedResponse[] = [
  {
    formId: seedUuid(101),
    respondentEmail: 'riley@pulse.dev',
    answers: [
      { position: 1, value: 'Riley' },
      { position: 2, value: 5 },
      { position: 3, value: ['Search engine'] },
      { position: 4, value: 'Nothing - the experience was great.' },
    ],
  },
  {
    formId: seedUuid(101),
    respondentEmail: 'sam@pulse.dev',
    answers: [
      { position: 1, value: 'Sam' },
      { position: 2, value: 3 },
      { position: 3, value: ['Social media'] },
      { position: 4, value: 'Faster support responses.' },
    ],
  },
  {
    formId: seedUuid(101),
    respondentEmail: 'taylor@pulse.dev',
    answers: [
      { position: 1, value: 'Taylor' },
      { position: 2, value: 4 },
      { position: 3, value: ['Friend or colleague'] },
      { position: 4, value: 'More integrations, please.' },
    ],
  },
  {
    formId: seedUuid(102),
    respondentEmail: 'sam@pulse.dev',
    answers: [
      { position: 1, value: 'Sam Rivera' },
      { position: 2, value: 'sam@pulse.dev' },
      {
        position: 3,
        value: 'I enjoy building tools that make work easier.',
      },
      { position: 4, value: 'sam-rivera-cv.pdf' },
    ],
  },
  {
    formId: seedUuid(102),
    respondentEmail: 'taylor@pulse.dev',
    answers: [
      { position: 1, value: 'Taylor Kim' },
      { position: 2, value: 'taylor@pulse.dev' },
      {
        position: 3,
        value: 'I want to grow with a team that ships thoughtfully.',
      },
      { position: 4, value: 'taylor-kim-cv.pdf' },
    ],
  },
  {
    formId: seedUuid(103),
    respondentEmail: 'riley@pulse.dev',
    answers: [
      { position: 1, value: ['March'] },
      { position: 2, value: 4 },
    ],
  },
  {
    formId: seedUuid(103),
    respondentEmail: 'sam@pulse.dev',
    answers: [
      { position: 1, value: ['April'] },
      { position: 2, value: 5 },
    ],
  },
];

async function seed(prisma: PrismaClient) {
  const formIds = forms.map((form) => form.id);
  const passwordHash = await argon2.hash(DEMO_PASSWORD);

  await prisma.$transaction(async (tx) => {
    await tx.analysis.deleteMany({ where: { formId: { in: formIds } } });
    await tx.answer.deleteMany({
      where: { response: { is: { formId: { in: formIds } } } },
    });
    await tx.response.deleteMany({ where: { formId: { in: formIds } } });
    await tx.question.deleteMany({ where: { formId: { in: formIds } } });
    await tx.form.deleteMany({ where: { id: { in: formIds } } });

    const usersByEmail = new Map<string, { id: string }>();

    for (const user of users) {
      const seededUser = await tx.user.upsert({
        where: { email: user.email },
        update: { name: user.name, role: user.role, passwordHash },
        create: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          passwordHash,
        },
      });
      usersByEmail.set(user.email, seededUser);
    }

    const questionsByFormId = new Map<
      string,
      { id: string; position: number }[]
    >();

    for (const form of forms) {
      const owner = usersByEmail.get(form.ownerEmail);
      if (!owner) {
        throw new Error(`Missing seed user for form "${form.title}".`);
      }

      const createdForm = await tx.form.create({
        data: {
          id: form.id,
          title: form.title,
          description: form.description,
          type: form.type,
          status: form.status,
          settings: form.settings,
          ownerId: owner.id,
          questions: {
            create: form.questions.map((question, index) => ({
              type: question.type,
              label: question.label,
              helpText: question.helpText,
              required: question.required ?? false,
              config: question.config,
              position: index + 1,
            })),
          },
        },
        include: { questions: true },
      });

      questionsByFormId.set(createdForm.id, createdForm.questions);
    }

    for (const response of responses) {
      const respondent = response.respondentEmail
        ? usersByEmail.get(response.respondentEmail)
        : undefined;

      if (response.respondentEmail && !respondent) {
        throw new Error(
          `Missing seed respondent "${response.respondentEmail}".`,
        );
      }

      const formQuestions = questionsByFormId.get(response.formId);
      if (!formQuestions) {
        throw new Error(`Missing seed form "${response.formId}".`);
      }

      await tx.response.create({
        data: {
          formId: response.formId,
          respondentId: respondent?.id ?? null,
          formVersion: 1,
          answers: {
            create: response.answers.map((answer) => {
              const question = formQuestions.find(
                (item) => item.position === answer.position,
              );

              if (!question) {
                throw new Error(
                  `Missing question at position ${answer.position} for form "${response.formId}".`,
                );
              }

              return { questionId: question.id, value: answer.value };
            }),
          },
        },
      });
    }
  }, { timeout: 30_000 });

  const [userCount, formCount, questionCount, responseCount, answerCount] =
    await Promise.all([
      prisma.user.count({
        where: { email: { in: users.map((user) => user.email) } },
      }),
      prisma.form.count({ where: { id: { in: formIds } } }),
      prisma.question.count({ where: { formId: { in: formIds } } }),
      prisma.response.count({ where: { formId: { in: formIds } } }),
      prisma.answer.count({
        where: { response: { is: { formId: { in: formIds } } } },
      }),
    ]);

  console.log(
    `Seeded ${userCount} users, ${formCount} forms, ${questionCount} questions, ${responseCount} responses, and ${answerCount} answers.`,
  );
  console.log(`Demo user password: ${DEMO_PASSWORD}`);
}

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not set. Copy .env.example to .env and try again.',
    );
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    await seed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Seeding failed:', error);
  process.exitCode = 1;
});

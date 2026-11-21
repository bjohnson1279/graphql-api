const mPrismaClient = {
  territory: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  doNotKnockRecord: {
    findMany: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  chatConversation: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  chatMessage: {
    count: jest.fn(),
    updateMany: jest.fn(),
    create: jest.fn(),
  },
  customer: {
    findFirst: jest.fn(),
  },
  contactLog: {
    create: jest.fn(),
  },
  cannedResponse: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  user: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
  },
  trainingCourse: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
  },
  employeeOnboardingTask: {
    findMany: jest.fn(),
  },
  employeeCertification: {
    create: jest.fn(),
  },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

import { territoryResolvers } from '../src/domains/sales/territoryResolvers';
import { chatResolvers } from '../src/domains/comms/chatResolvers';
import { hrResolvers } from '../src/domains/hr/resolvers';

const ctx = { tenantId: 't-1', actor: { id: 'u-1', tenantId: 't-1', role: 'MANAGER' } };

describe('GraphQL Domain Resolvers (Territory, Chat, HR)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('territoryResolvers computes territory stats and analytics', async () => {
    mPrismaClient.territory.findMany.mockResolvedValueOnce([
      {
        id: 'ter-1',
        name: 'East Zone',
        quotaTarget: 20,
        canvassPins: [{ status: 'SOLD' }, { status: 'PITCHED' }],
        doNotKnockRecords: [{ id: 'dnk-1' }],
      },
    ]);
    const list = await territoryResolvers.Query.territories(null, {}, ctx);
    expect(list[0].stats).toEqual(
      expect.objectContaining({ totalPins: 2, sold: 1, pitched: 1, dnkCount: 1, penetrationRate: 50 })
    );

    mPrismaClient.territory.findUnique.mockResolvedValueOnce(null);
    await expect(territoryResolvers.Query.territoryAnalytics(null, { id: 'missing' })).rejects.toThrow(
      'Territory not found'
    );
  });

  it('chatResolvers queries conversations, marks read, and creates canned responses', async () => {
    mPrismaClient.chatConversation.findMany.mockResolvedValueOnce([{ id: 'c-1', messages: [] }]);
    mPrismaClient.chatMessage.count.mockResolvedValueOnce(2);
    const convs = await chatResolvers.Query.chatConversations(null, { status: 'OPEN' }, ctx);
    expect(convs[0].unreadCount).toBe(2);

    mPrismaClient.chatConversation.findFirst.mockResolvedValueOnce({ id: 'c-1', messages: [] });
    mPrismaClient.chatMessage.updateMany.mockResolvedValueOnce({ count: 2 });
    const conv = await chatResolvers.Query.chatConversation(null, { id: 'c-1' }, ctx);
    expect(conv?.unreadCount).toBe(0);

    mPrismaClient.cannedResponse.create.mockResolvedValueOnce({ id: 'cr-1', shortcut: '/thanks' });
    const canned = await chatResolvers.Mutation.createCannedResponse(
      null,
      { shortcut: 'thanks', title: 'Thanks', content: 'Thank you!' },
      ctx
    );
    expect(mPrismaClient.cannedResponse.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ shortcut: '/thanks' }) })
    );
    expect(canned.shortcut).toBe('/thanks');
  });

  it('hrResolvers queries staff/courses/onboarding and validates tenant on assignCertification', async () => {
    mPrismaClient.user.findMany.mockResolvedValueOnce([{ id: 'u-2', email: 'rep@example.com' }]);
    const staff = await hrResolvers.Query.staffDirectory(null, {}, ctx);
    expect(staff).toHaveLength(1);

    mPrismaClient.user.findFirst.mockResolvedValueOnce(null);
    mPrismaClient.trainingCourse.findFirst.mockResolvedValueOnce({ id: 'c-1' });
    await expect(
      hrResolvers.Mutation.assignCertification(null, { userId: 'u-bad', courseId: 'c-1' }, ctx)
    ).rejects.toThrow('User or course not found');

    mPrismaClient.user.findFirst.mockResolvedValueOnce({ id: 'u-2' });
    mPrismaClient.trainingCourse.findFirst.mockResolvedValueOnce({ id: 'c-1' });
    mPrismaClient.employeeCertification.create.mockResolvedValueOnce({ id: 'cert-1', status: 'active' });
    const cert = await hrResolvers.Mutation.assignCertification(null, { userId: 'u-2', courseId: 'c-1' }, ctx);
    expect(cert.status).toBe('active');
  });
});

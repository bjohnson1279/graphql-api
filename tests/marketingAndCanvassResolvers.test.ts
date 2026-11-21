const mPrismaClient = {
  campaign: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  canvassPin: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  contactLog: {
    create: jest.fn(),
  },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

import { marketingResolvers } from '../src/domains/sales/marketingResolvers';
import { canvassResolvers } from '../src/domains/sales/resolvers';

const ctx = { tenantId: 't-1' };

describe('GraphQL Marketing & Canvass Resolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('marketingResolvers lists, fetches, and creates tenant-scoped campaigns', async () => {
    mPrismaClient.campaign.findMany.mockResolvedValueOnce([{ id: 'camp-1', name: 'Spring' }]);
    const list = await marketingResolvers.Query.campaigns(null, {}, ctx);
    expect(list).toHaveLength(1);

    mPrismaClient.campaign.findUnique.mockResolvedValueOnce({ id: 'camp-1', name: 'Spring' });
    const single = await marketingResolvers.Query.campaign(null, { id: 'camp-1' }, ctx);
    expect(single?.id).toBe('camp-1');

    mPrismaClient.campaign.create.mockResolvedValueOnce({ id: 'camp-2', name: 'Fall', status: 'draft' });
    const created = await marketingResolvers.Mutation.createCampaign(
      null,
      { name: 'Fall', budget: 500, startDate: '2026-09-01', endDate: '2026-10-01' },
      ctx
    );
    expect(created.status).toBe('draft');
  });

  it('canvassResolvers lists/creates pins and logs contacts', async () => {
    mPrismaClient.canvassPin.findMany.mockResolvedValueOnce([{ id: 'pin-1', status: 'PITCHED' }]);
    const pins = await canvassResolvers.Query.canvassPins();
    expect(pins).toHaveLength(1);

    mPrismaClient.canvassPin.create.mockResolvedValueOnce({ id: 'pin-2', status: 'SOLD' });
    const pin = await canvassResolvers.Mutation.createCanvassPin(null, {
      salesRepId: 'rep-1',
      lat: 34.05,
      lng: -118.24,
      status: 'SOLD',
    });
    expect(pin.status).toBe('SOLD');

    mPrismaClient.contactLog.create.mockResolvedValueOnce({ id: 'log-1', channel: 'CALL' });
    const log = await canvassResolvers.Mutation.logContact(null, {
      customerId: 'cust-1',
      channel: 'CALL',
      direction: 'OUTBOUND',
      summary: 'Follow up call',
    });
    expect(log.channel).toBe('CALL');
  });
});

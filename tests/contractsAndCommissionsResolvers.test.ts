const mPrismaClient = {
  serviceContract: {
    findMany: jest.fn(),
  },
  commission: {
    findMany: jest.fn(),
  },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

import { contractResolvers } from '../src/domains/crm/contractResolvers';
import { commissionResolvers } from '../src/domains/billing/commissionResolvers';

describe('GraphQL Contract & Commission Resolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('contractResolvers scopes serviceContracts by tenantId and optional customerId', async () => {
    mPrismaClient.serviceContract.findMany.mockResolvedValueOnce([{ id: 'sc-1', cadence: 'QUARTERLY' }]);
    const res = await contractResolvers.Query.serviceContracts(
      null,
      { customerId: 'c-1' },
      { actor: { tenantId: 't-1' } }
    );
    expect(mPrismaClient.serviceContract.findMany).toHaveBeenCalledWith({
      where: { tenantId: 't-1', customerId: 'c-1' },
    });
    expect(res).toHaveLength(1);
  });

  it('commissionResolvers filters commissions by optional salesRepId', async () => {
    mPrismaClient.commission.findMany.mockResolvedValueOnce([{ id: 'comm-1', amount: 120 }]);
    const res = await commissionResolvers.Query.commissions(null, { salesRepId: 'rep-1' });
    expect(mPrismaClient.commission.findMany).toHaveBeenCalledWith({ where: { salesRepId: 'rep-1' } });
    expect(res).toHaveLength(1);
  });
});

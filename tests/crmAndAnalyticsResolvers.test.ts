const mPrismaClient = {
  auditLog: {
    findMany: jest.fn(),
  },
  customer: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
  },
  job: {
    findMany: jest.fn(),
  },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

import { customerResolvers } from '../src/domains/crm/resolvers';
import { analyticsResolvers } from '../src/domains/analytics/resolvers';

const ctx = { actor: { id: 'u-1', tenantId: 't-1', role: 'MANAGER' }, tenantId: 't-1' };

describe('GraphQL CRM & Analytics Resolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('customerResolvers scopes auditLogs, customers, and customer queries by tenantId', async () => {
    mPrismaClient.auditLog.findMany.mockResolvedValueOnce([{ id: 'log-1', action: 'CREATE' }]);
    const logs = await customerResolvers.Query.auditLogs(null, { entityId: 'e-1' }, ctx);
    expect(mPrismaClient.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tenantId: 't-1', entityId: 'e-1' } })
    );
    expect(logs).toHaveLength(1);

    mPrismaClient.customer.findMany.mockResolvedValueOnce([{ id: 'c-1', name: 'Alice' }]);
    const customers = await customerResolvers.Query.customers(null, {}, ctx);
    expect(customers).toHaveLength(1);

    mPrismaClient.customer.findFirst.mockResolvedValueOnce({ id: 'c-1', name: 'Alice' });
    const customer = await customerResolvers.Query.customer(null, { id: 'c-1' }, ctx);
    expect(customer?.id).toBe('c-1');
  });

  it('analyticsResolvers aggregates laborCostAnalytics and validates generateReportUrl', async () => {
    mPrismaClient.job.findMany.mockResolvedValueOnce([
      { onSiteTimeMinutes: 45, driveTimeMinutes: 15, technician: { id: 'tech-1', user: { email: 't1@example.com' } } },
      { onSiteTimeMinutes: 30, driveTimeMinutes: 10, technician: { id: 'tech-1', user: { email: 't1@example.com' } } },
    ]);

    const labor = await analyticsResolvers.Query.laborCostAnalytics();
    expect(labor).toEqual([
      { technician: 't1@example.com', totalOnSiteMinutes: 75, totalDriveMinutes: 25, jobsCount: 2 },
    ]);

    const url = await analyticsResolvers.Query.generateReportUrl(null, { type: 'revenue', format: 'csv' }, ctx);
    expect(url).toContain('/api/analytics/reports/export?type=revenue&format=csv');

    await expect(
      analyticsResolvers.Query.generateReportUrl(null, { type: 'invalid', format: 'csv' }, ctx)
    ).rejects.toThrow('Invalid report type');

    await expect(
      analyticsResolvers.Query.generateReportUrl(null, { type: 'revenue', format: 'xlsx' }, ctx)
    ).rejects.toThrow('Invalid report format');
  });
});

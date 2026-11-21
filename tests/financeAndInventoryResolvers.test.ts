const mPrismaClient = {
  invoice: {
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  job: {
    update: jest.fn(),
  },
  quote: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  inventoryItem: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  purchaseOrder: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  chemicalApplicationLog: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

import { financeResolvers } from '../src/domains/billing/resolvers';
import { inventoryResolvers } from '../src/domains/dispatch/inventoryResolvers';

const ctx = { tenantId: 't-1', user: { tenantId: 't-1' }, actor: { id: 'u-1', tenantId: 't-1', role: 'MANAGER' } };

describe('GraphQL Finance & Inventory Resolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('financeResolvers handles invoices, quotes, and ERP sync', async () => {
    mPrismaClient.invoice.findMany.mockResolvedValueOnce([{ id: 'inv-1', status: 'unpaid' }]);
    const invoices = await financeResolvers.Query.invoices(null, { customerId: 'c-1' });
    expect(invoices).toHaveLength(1);

    mPrismaClient.invoice.create.mockResolvedValueOnce({ id: 'inv-2', jobId: 'j-1', status: 'unpaid' });
    mPrismaClient.job.update.mockResolvedValueOnce({ id: 'j-1', status: 'invoiced' });
    const created = await financeResolvers.Mutation.createInvoice(null, { jobId: 'j-1', totalAmount: 120 });
    expect(created.id).toBe('inv-2');
    expect(mPrismaClient.job.update).toHaveBeenCalledWith({ where: { id: 'j-1' }, data: { status: 'invoiced' } });

    mPrismaClient.quote.create.mockResolvedValueOnce({ id: 'q-1', status: 'draft' });
    const quote = await financeResolvers.Mutation.createQuote(null, { customerId: 'c-1', propertyId: 'p-1', totalAmount: 200 });
    expect(quote.status).toBe('draft');

    const sync = await financeResolvers.Mutation.triggerErpSync(null, {
      provider: 'xero',
      resourceId: 'inv-2',
      resourceType: 'invoice',
      payload: {},
    });
    expect(sync).toEqual({ status: 'mock' });
  });

  it('inventoryResolvers aggregates EPA reports and auto-drafts PO on low stock', async () => {
    mPrismaClient.chemicalApplicationLog.findMany.mockResolvedValueOnce([
      {
        id: 'log-1',
        chemicalName: 'Bifenthrin',
        epaRegistrationNo: 'EPA-123',
        quantityUsed: 2.5,
        unit: 'oz',
        targetPests: ['ants', 'spiders'],
      },
      {
        id: 'log-2',
        chemicalName: 'Bifenthrin',
        epaRegistrationNo: 'EPA-123',
        quantityUsed: 1.5,
        unit: 'oz',
        targetPests: 'ants, roaches',
      },
    ]);

    const report = await inventoryResolvers.Query.epaReport(null, { chemicalName: 'Bifenthrin' });
    expect(report.totalApplications).toBe(2);
    expect(report.summary[0]).toEqual(
      expect.objectContaining({
        chemicalName: 'Bifenthrin',
        totalQuantity: 4,
        applicationCount: 2,
      })
    );

    mPrismaClient.inventoryItem.findUnique.mockResolvedValueOnce({
      id: 'item-1',
      tenantId: 't-1',
      quantity: 6,
      minimumThreshold: 5,
    });
    mPrismaClient.inventoryItem.update.mockResolvedValueOnce({
      id: 'item-1',
      tenantId: 't-1',
      quantity: 4,
      minimumThreshold: 5,
    });
    mPrismaClient.purchaseOrder.create.mockResolvedValueOnce({ id: 'po-1', quantity: 20, status: 'draft' });
    mPrismaClient.chemicalApplicationLog.create.mockResolvedValueOnce({ id: 'log-3', chemicalName: 'Bifenthrin' });

    const res = await inventoryResolvers.Mutation.recordChemicalApplication(
      null,
      {
        jobId: 'j-1',
        technicianId: 'tech-1',
        chemicalName: 'Bifenthrin',
        inventoryItemId: 'item-1',
        quantityUsed: 2,
        unit: 'oz',
      },
      ctx
    );
    expect(res.success).toBe(true);
    expect(res.inventoryUpdated).toBe(true);
    expect(res.lowStockWarning).toBe(true);
    expect(res.purchaseOrderDrafted).toEqual({ id: 'po-1', quantity: 20, status: 'draft' });
  });
});

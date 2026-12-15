const mPrisma = {
  chemicalApplicationLog: { findMany: jest.fn() },
  campaign: { findFirst: jest.fn() },
  customer: { findFirst: jest.fn() },
  property: { findFirst: jest.fn() },
  serviceContract: { create: jest.fn() },
  automatedFollowup: { create: jest.fn() },
};

jest.mock('@prisma/client', () => ({ PrismaClient: jest.fn(() => mPrisma) }));

import { inventoryResolvers } from '../src/domains/dispatch/inventoryResolvers';
import { scheduleFollowup } from '../src/domains/sales/followupController';
import { createContract } from '../src/domains/crm/contractController';

const CUSTOMER = '11111111-1111-4111-8111-111111111111';
const PROPERTY = '22222222-2222-4222-8222-222222222222';
const CAMPAIGN = '33333333-3333-4333-8333-333333333333';
const manager = { id: 'u-1', role: 'MANAGER', tenantId: 't-1' };

function mockRes() {
  const res: any = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('REST parity gaps', () => {
  beforeEach(() => jest.clearAllMocks());

  it('chemicalLogs is scoped to the caller tenant through the job', async () => {
    mPrisma.chemicalApplicationLog.findMany.mockResolvedValueOnce([]);
    await inventoryResolvers.Query.chemicalLogs(null, { jobId: 'j1' }, { tenantId: 't-1' });
    expect(mPrisma.chemicalApplicationLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { job: { tenantId: 't-1' }, jobId: 'j1' },
    }));
  });

  describe('POST /marketing/followups', () => {
    const body = { customerId: CUSTOMER, campaignId: CAMPAIGN, sequenceType: ' winback ', scheduledDate: '2027-02-01T15:00:00Z' };

    it('schedules a follow-up for a tenant customer and campaign', async () => {
      mPrisma.customer.findFirst.mockResolvedValueOnce({ id: CUSTOMER });
      mPrisma.campaign.findFirst.mockResolvedValueOnce({ id: CAMPAIGN });
      mPrisma.automatedFollowup.create.mockResolvedValueOnce({ id: 'f-1' });
      const res = mockRes();
      await scheduleFollowup({ user: manager, body } as any, res);
      expect(mPrisma.customer.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: CUSTOMER, user: { tenantId: 't-1' } } }));
      expect(mPrisma.campaign.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: CAMPAIGN, tenantId: 't-1' } }));
      expect(mPrisma.automatedFollowup.create).toHaveBeenCalledWith({ data: {
        tenantId: 't-1', customerId: CUSTOMER, campaignId: CAMPAIGN, sequenceType: 'winback', scheduledDate: new Date(body.scheduledDate),
      } });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({ id: 'f-1' });
    });

    it('allows a follow-up without a campaign', async () => {
      mPrisma.customer.findFirst.mockResolvedValueOnce({ id: CUSTOMER });
      mPrisma.automatedFollowup.create.mockResolvedValueOnce({ id: 'f-2' });
      const res = mockRes();
      await scheduleFollowup({ user: manager, body: { ...body, campaignId: undefined } } as any, res);
      expect(mPrisma.campaign.findFirst).not.toHaveBeenCalled();
      expect(mPrisma.automatedFollowup.create).toHaveBeenCalledWith({ data: expect.objectContaining({ campaignId: null }) });
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it.each([
      [{ ...body, customerId: 'x' }],
      [{ ...body, campaignId: 'x' }],
      [{ ...body, sequenceType: '' }],
      [{ ...body, sequenceType: 'x'.repeat(101) }],
      [{ ...body, scheduledDate: 'later' }],
    ])('rejects an invalid body with 400 (%#)', async bad => {
      const res = mockRes();
      await scheduleFollowup({ user: manager, body: bad } as any, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(mPrisma.customer.findFirst).not.toHaveBeenCalled();
    });

    it('is 404 for another tenant\'s customer or campaign', async () => {
      mPrisma.customer.findFirst.mockResolvedValueOnce(null);
      const noCustomer = mockRes();
      await scheduleFollowup({ user: manager, body } as any, noCustomer);
      expect(noCustomer.status).toHaveBeenCalledWith(404);

      mPrisma.customer.findFirst.mockResolvedValueOnce({ id: CUSTOMER });
      mPrisma.campaign.findFirst.mockResolvedValueOnce(null);
      const noCampaign = mockRes();
      await scheduleFollowup({ user: manager, body } as any, noCampaign);
      expect(noCampaign.status).toHaveBeenCalledWith(404);
      expect(mPrisma.automatedFollowup.create).not.toHaveBeenCalled();
    });

    it('reports a database failure as 500', async () => {
      mPrisma.customer.findFirst.mockRejectedValueOnce(new Error('down'));
      const res = mockRes();
      await scheduleFollowup({ user: manager, body } as any, res);
      expect(res.status).toHaveBeenCalledWith(500);
    });
  });

  describe('POST /contracts', () => {
    const body = { customerId: CUSTOMER, propertyId: PROPERTY, cadence: 'QUARTERLY', startDate: '2027-01-01', recurringAmount: '120.50' };

    it('creates a contract for a tenant customer and property', async () => {
      mPrisma.customer.findFirst.mockResolvedValueOnce({ id: CUSTOMER });
      mPrisma.property.findFirst.mockResolvedValueOnce({ id: PROPERTY });
      mPrisma.serviceContract.create.mockResolvedValueOnce({ id: 'sc-1' });
      const res = mockRes();
      await createContract({ user: manager, body } as any, res);
      expect(mPrisma.property.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: PROPERTY, customerId: CUSTOMER } }));
      expect(mPrisma.serviceContract.create).toHaveBeenCalledWith({ data: expect.objectContaining({
        tenantId: 't-1', cadence: 'QUARTERLY', recurringAmount: 120.5, autoRenew: true, endDate: null,
      }) });
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it('accepts snake_case bodies', async () => {
      mPrisma.customer.findFirst.mockResolvedValueOnce({ id: CUSTOMER });
      mPrisma.property.findFirst.mockResolvedValueOnce({ id: PROPERTY });
      mPrisma.serviceContract.create.mockResolvedValueOnce({ id: 'sc-2' });
      const res = mockRes();
      await createContract({ user: manager, body: { customer_id: CUSTOMER, property_id: PROPERTY, cadence: 'ONE_TIME', start_date: '2027-01-01', end_date: '2027-06-01', auto_renew: false } } as any, res);
      expect(mPrisma.serviceContract.create).toHaveBeenCalledWith({ data: expect.objectContaining({ autoRenew: false, recurringAmount: null }) });
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it('is limited to managers', async () => {
      const res = mockRes();
      await createContract({ user: { ...manager, role: 'TECHNICIAN' }, body } as any, res);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it.each([
      [{ ...body, propertyId: 'x' }],
      [{ ...body, cadence: 'DAILY' }],
      [{ ...body, startDate: 'whenever' }],
      [{ ...body, endDate: 'never' }],
      [{ ...body, recurringAmount: 'free' }],
    ])('rejects an invalid body with 400 (%#)', async bad => {
      const res = mockRes();
      await createContract({ user: manager, body: bad } as any, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('is 404 when the customer or property is not the tenant\'s, 500 on failure', async () => {
      mPrisma.customer.findFirst.mockResolvedValueOnce(null);
      const noCustomer = mockRes();
      await createContract({ user: manager, body } as any, noCustomer);
      expect(noCustomer.status).toHaveBeenCalledWith(404);

      mPrisma.customer.findFirst.mockResolvedValueOnce({ id: CUSTOMER });
      mPrisma.property.findFirst.mockResolvedValueOnce(null);
      const noProperty = mockRes();
      await createContract({ user: manager, body } as any, noProperty);
      expect(noProperty.status).toHaveBeenCalledWith(404);

      mPrisma.customer.findFirst.mockRejectedValueOnce(new Error('down'));
      const failed = mockRes();
      await createContract({ user: manager, body } as any, failed);
      expect(failed.status).toHaveBeenCalledWith(500);
    });
  });
});

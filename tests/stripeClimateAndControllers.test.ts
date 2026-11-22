import { EventEmitter } from 'events';

const mockStripe = {
  customers: { create: jest.fn() },
  paymentIntents: { create: jest.fn() },
  paymentMethods: { list: jest.fn() },
  webhooks: { constructEvent: jest.fn() },
};

jest.mock('stripe', () => jest.fn().mockImplementation(() => mockStripe));

const mockHttpsGet = jest.fn();
jest.mock('https', () => ({
  get: (...args: any[]) => mockHttpsGet(...args),
}));

const mPrismaClient: any = {
  user: { findMany: jest.fn(), findFirst: jest.fn() },
  trainingCourse: { findMany: jest.fn(), findFirst: jest.fn() },
  employeeCertification: { create: jest.fn() },
  serviceContract: { findMany: jest.fn() },
  commission: { findMany: jest.fn() },
  invoice: { findMany: jest.fn(), update: jest.fn() },
  payment: { create: jest.fn() },
  serviceAgreement: { findUnique: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

const mockGenerateExecute = jest.fn();
const mockSignExecute = jest.fn();
const mockRepoSave = jest.fn();

jest.mock('../src/infrastructure/sales/PrismaServiceAgreementRepository', () => ({
  PrismaServiceAgreementRepository: jest.fn().mockImplementation(() => ({
    save: (...args: any[]) => mockRepoSave(...args),
  })),
}));
jest.mock('../src/application/sales/GenerateAgreementUseCase', () => ({
  GenerateAgreementUseCase: jest.fn().mockImplementation(() => ({
    execute: (...args: any[]) => mockGenerateExecute(...args),
  })),
}));
jest.mock('../src/application/sales/SignAgreementUseCase', () => ({
  SignAgreementUseCase: jest.fn().mockImplementation(() => ({
    execute: (...args: any[]) => mockSignExecute(...args),
  })),
}));
jest.mock('pdfkit', () =>
  jest.fn().mockImplementation(() => ({
    pipe: jest.fn(),
    fontSize: jest.fn().mockReturnThis(),
    text: jest.fn().mockReturnThis(),
    end: jest.fn(),
  }))
);
jest.mock('fs', () => ({
  existsSync: jest.fn(() => true),
  mkdirSync: jest.fn(),
  createWriteStream: jest.fn(() => ({})),
}));

import { stripeService } from '../src/domains/billing/stripeService';
import { processAutoCharges } from '../src/domains/billing/autoCharge';
import { ClimateService } from '../src/domains/analytics/ClimateService';
import { getStaff, getCourses, assignCertification } from '../src/domains/hr/hrController';
import { getFinancialReport } from '../src/domains/billing/financeController';
import { AgreementService } from '../src/domains/sales/AgreementService';

function mockRes() {
  const res: any = {
    statusCode: 200,
    body: undefined,
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    json(b: any) {
      this.body = b;
      return this;
    },
  };
  return res;
}

describe('StripeService, ClimateService HTTP, HR/Finance Controllers, and AgreementService (GraphQL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stripeService creates customers, intents, webhook events, and charges cards', async () => {
    mockStripe.customers.create.mockResolvedValueOnce({ id: 'cus_1' });
    expect(await stripeService.createCustomer('a@b.com', 'Alice')).toEqual({ id: 'cus_1' });

    mockStripe.paymentIntents.create.mockResolvedValueOnce({ id: 'pi_1' });
    expect(await stripeService.createPaymentIntent(1000, 'usd', 'cus_1')).toEqual({ id: 'pi_1' });

    mockStripe.webhooks.constructEvent.mockReturnValueOnce({ type: 'invoice.paid' });
    expect(stripeService.constructEvent(Buffer.from('{}'), 'sig')).toEqual({ type: 'invoice.paid' });

    mockStripe.paymentMethods.list.mockResolvedValueOnce({ data: [{ id: 'pm_1' }] });
    mockStripe.paymentIntents.create.mockResolvedValueOnce({ id: 'pi_2' });
    expect(await stripeService.chargeCustomer('cus_1', 2000)).toEqual({ id: 'pi_2' });

    mockStripe.paymentMethods.list.mockResolvedValueOnce({ data: [] });
    await expect(stripeService.chargeCustomer('cus_empty', 500)).rejects.toThrow('No payment methods found');

    mPrismaClient.invoice.findMany.mockResolvedValueOnce([
      { id: 'inv-g1', totalAmount: 95.0, job: { customerId: 'cust-g1' } },
    ]);
    mockStripe.paymentIntents.create.mockResolvedValueOnce({ id: 'pi_g_auto' });
    mPrismaClient.payment.create.mockResolvedValueOnce({ id: 'pmt-g1' });
    mPrismaClient.invoice.update.mockResolvedValueOnce({ id: 'inv-g1', status: 'paid' });

    const autoSummary = await processAutoCharges(mPrismaClient);
    expect(autoSummary).toEqual({ processed: 1, succeeded: 1, failed: 0 });
  });

  it('ClimateService.getClimateData parses Open-Meteo, caches, and falls back on errors', async () => {
    mockHttpsGet.mockImplementationOnce((_url: string, _opts: any, cb: (res: any) => void) => {
      const res = new EventEmitter() as any;
      res.statusCode = 200;
      const req = new EventEmitter() as any;
      req.destroy = jest.fn();
      process.nextTick(() => {
        cb(res);
        res.emit(
          'data',
          JSON.stringify({
            current: {
              temperature_2m: 78,
              relative_humidity_2m: 55,
              precipitation: 0,
              wind_speed_10m: 5,
              weather_code: 0,
            },
          })
        );
        res.emit('end');
      });
      return req;
    });

    const live = await ClimateService.getClimateData(33.5, -117.5);
    expect(live.source).toBe('open-meteo');
    const cached = await ClimateService.getClimateData(33.5, -117.5);
    expect(cached.cached).toBe(true);

    mockHttpsGet.mockImplementationOnce(() => {
      const req = new EventEmitter() as any;
      req.destroy = jest.fn();
      process.nextTick(() => req.emit('error', new Error('offline')));
      return req;
    });
    const fb = await ClimateService.getClimateData(36.0, -115.0);
    expect(fb.source).toBe('offline-ambient-fallback');
  });

  it('hrController strips passwordHash, lists courses, and assigns certifications', async () => {
    mPrismaClient.user.findMany.mockResolvedValueOnce([
      { id: 'u-1', email: 'tech@example.com', passwordHash: 'secret', role: 'TECHNICIAN' },
    ]);
    const rStaff = mockRes();
    await getStaff({ user: { tenantId: 't-1' } } as any, rStaff);
    expect(rStaff.body[0].passwordHash).toBeUndefined();

    mPrismaClient.trainingCourse.findMany.mockResolvedValueOnce([{ id: 'c-1', title: 'Safety' }]);
    const rCourses = mockRes();
    await getCourses({ user: { tenantId: 't-1' } } as any, rCourses);
    expect(rCourses.body).toHaveLength(1);

    mPrismaClient.user.findFirst.mockResolvedValueOnce({ id: 'u-1' });
    mPrismaClient.trainingCourse.findFirst.mockResolvedValueOnce({ id: 'c-1' });
    mPrismaClient.employeeCertification.create.mockResolvedValueOnce({ id: 'cert-1' });
    const rAssign = mockRes();
    await assignCertification(
      { user: { tenantId: 't-1' }, body: { userId: 'u-1', courseId: 'c-1', expiresAt: '2027-01-01' } } as any,
      rAssign
    );
    expect(rAssign.statusCode).toBe(201);

    mPrismaClient.user.findFirst.mockResolvedValueOnce(null);
    mPrismaClient.trainingCourse.findFirst.mockResolvedValueOnce(null);
    const r404 = mockRes();
    await assignCertification({ user: { tenantId: 't-1' }, body: { userId: 'x', courseId: 'y' } } as any, r404);
    expect(r404.statusCode).toBe(404);
  });

  it('financeController calculates MRR/ARR across cadences and commissions', async () => {
    mPrismaClient.serviceContract.findMany.mockResolvedValueOnce([
      { cadence: 'MONTHLY', recurringAmount: 100 },
      { cadence: 'QUARTERLY', recurringAmount: 300 },
      { cadence: 'SEMI_ANNUALLY', recurringAmount: 600 },
      { cadence: 'ANNUALLY', recurringAmount: 1200 },
      { cadence: 'BI_MONTHLY', recurringAmount: 200 },
    ]);
    mPrismaClient.commission.findMany.mockResolvedValueOnce([{ amount: 50 }, { amount: 25 }]);
    mPrismaClient.invoice.findMany.mockResolvedValueOnce([
      { id: 'inv-1', status: 'unpaid', totalAmount: 150 },
      { id: 'inv-2', status: 'paid', totalAmount: 200 },
    ]);

    const res = mockRes();
    await getFinancialReport({} as any, res);
    expect(res.body.mrr).toBe(500);
    expect(res.body.arr).toBe(6000);
    expect(res.body.totalCommissions).toBe(75);
    expect(res.body.outstandingInvoices).toHaveLength(1);
  });

  it('AgreementService generates PDF and signs agreements', async () => {
    const setPdfUrl = jest.fn();
    mockGenerateExecute.mockResolvedValueOnce({ id: 'agr-1', setPdfUrl });
    mPrismaClient.serviceAgreement.findUnique.mockResolvedValueOnce({ id: 'agr-1', pdfUrl: '/uploads/agreements/agr-1.pdf' });

    const svc = new AgreementService();
    const created = await svc.generateAgreement('t-1', 'c-1', 'p-1', 'MONTHLY', 149, new Date('2026-12-01'));
    expect(setPdfUrl).toHaveBeenCalledWith('/uploads/agreements/agr-1.pdf');
    expect(created?.id).toBe('agr-1');

    mockSignExecute.mockResolvedValueOnce({ agreement: { id: 'agr-1' } });
    mPrismaClient.serviceAgreement.findUnique.mockResolvedValueOnce({ id: 'agr-1', status: 'SIGNED' });
    const signed = await svc.signAgreement('agr-1', '<svg/>');
    expect(signed?.status).toBe('SIGNED');
  });
});

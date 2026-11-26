const mockPrisma: any = {
  property: { findFirst: jest.fn(), findMany: jest.fn() },
  propertyPestRiskScore: { create: jest.fn().mockResolvedValue({}) },
  invoice: { findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
  job: { update: jest.fn() },
  quote: { findMany: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
  payment: { findUnique: jest.fn() },
};

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn().mockImplementation(() => mockPrisma),
}));

const mockGetClimate = jest.fn();
jest.mock('../src/domains/analytics/ClimateService', () => ({
  ClimateService: {
    getClimateData: (...args: any[]) => mockGetClimate(...args),
  },
}));

const mockAcceptExec = jest.fn();
const mockPaymentExec = jest.fn();
const mockReportExec = jest.fn();

jest.mock('../src/infrastructure/billing/PrismaQuoteRepository', () => ({ PrismaQuoteRepository: jest.fn() }));
jest.mock('../src/infrastructure/billing/PrismaInvoiceRepository', () => ({ PrismaInvoiceRepository: jest.fn() }));
jest.mock('../src/infrastructure/billing/PrismaPaymentRepository', () => ({ PrismaPaymentRepository: jest.fn() }));
jest.mock('../src/application/billing/AcceptQuoteUseCase', () => ({
  AcceptQuoteUseCase: jest.fn().mockImplementation(() => ({ execute: (...a: any[]) => mockAcceptExec(...a) })),
}));
jest.mock('../src/application/billing/RecordPaymentUseCase', () => ({
  RecordPaymentUseCase: jest.fn().mockImplementation(() => ({ execute: (...a: any[]) => mockPaymentExec(...a) })),
}));
jest.mock('../src/application/billing/GetFinancialReportUseCase', () => ({
  GetFinancialReportUseCase: jest.fn().mockImplementation(() => ({ execute: (...a: any[]) => mockReportExec(...a) })),
}));

import { PestRiskService } from '../src/domains/analytics/pestRiskService';
import { financeResolvers } from '../src/domains/billing/resolvers';

describe('GraphQL API: PestRiskService and billing financeResolvers full coverage', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('PestRiskService', () => {
    it('evaluates all seasonal vectors and throws when property is missing', async () => {
      expect(PestRiskService.getSeasonalVector(3).vector).toBe('SPRING_EMERGENCE');
      expect(PestRiskService.getSeasonalVector(6).vector).toBe('SUMMER_PEAK');
      expect(PestRiskService.getSeasonalVector(9).vector).toBe('FALL_NESTING');
      expect(PestRiskService.getSeasonalVector(0).vector).toBe('WINTER_DORMANCY');

      mockPrisma.property.findFirst.mockResolvedValueOnce(null);
      await expect(PestRiskService.calculatePropertyRisk('missing', 't1')).rejects.toThrow('not found');
    });

    it('calculates risk across pest types, decay windows, climate thresholds, and photo vulnerability tags', async () => {
      const daysAgo = (d: number) => new Date(Date.now() - d * 86400000);
      mockPrisma.propertyPestRiskScore.create.mockResolvedValue({});

      // Case 1: Termites + >75 days + hot/humid/rain + moisture & wood rot tags -> CRITICAL
      mockGetClimate.mockResolvedValueOnce({
        temperature: 90, relativeHumidity: 80, precipitation: 0.5, windSpeed: 10, conditionSummary: 'Storm', source: 'open-meteo',
      });
      mockPrisma.property.findFirst.mockResolvedValueOnce({
        id: 'p1', address: '1 Oak', lat: 35, lng: -105,
        photos: [{ tags: ['moisture', 'wood rot'] }],
        jobs: [{ chemicalLogs: [{ appliedAt: daysAgo(90), chemicalName: 'Termidor', targetPests: ['Termite'] }] }],
      });
      const r1 = await PestRiskService.calculatePropertyRisk('p1', 't1');
      expect(r1.primaryTargetPest).toBe('Subterranean Termites');
      expect(r1.riskLevel).toBe('CRITICAL');

      // Case 2: Roaches + 10 days + cold/dry -> lower decay
      mockGetClimate.mockResolvedValueOnce({
        temperature: 40, relativeHumidity: 30, precipitation: 0, windSpeed: 5, conditionSummary: 'Cold', source: 'open-meteo',
      });
      mockPrisma.property.findFirst.mockResolvedValueOnce({
        id: 'p2', address: '2 Oak', lat: null, lng: null,
        photos: [],
        jobs: [{ chemicalLogs: [{ appliedAt: daysAgo(10), chemicalName: 'Advion', targetPests: ['Cockroach'] }] }],
      });
      const r2 = await PestRiskService.calculatePropertyRisk('p2', 't1');
      expect(r2.primaryTargetPest).toBe('German Cockroaches');

      // Case 3: Rodents + 40 days + mild climate
      mockGetClimate.mockResolvedValueOnce({
        temperature: 70, relativeHumidity: 50, precipitation: 0, windSpeed: 5, conditionSummary: 'Clear', source: 'open-meteo',
      });
      mockPrisma.property.findFirst.mockResolvedValueOnce({
        id: 'p3', address: '3 Oak', lat: 40, lng: -105,
        photos: [],
        jobs: [{ chemicalLogs: [{ appliedAt: daysAgo(40), chemicalName: 'Bait', targetPests: ['Mouse'] }] }],
      });
      const r3 = await PestRiskService.calculatePropertyRisk('p3', 't1');
      expect(r3.primaryTargetPest).toBe('Rodents (Mice/Rats)');

      // Case 4: Wasps + 65 days
      mockGetClimate.mockResolvedValueOnce({
        temperature: 70, relativeHumidity: 50, precipitation: 0, windSpeed: 5, conditionSummary: 'Clear', source: 'open-meteo',
      });
      mockPrisma.property.findFirst.mockResolvedValueOnce({
        id: 'p4', address: '4 Oak', lat: 40, lng: -105,
        photos: [],
        jobs: [{ chemicalLogs: [{ appliedAt: daysAgo(65), chemicalName: 'Spray', targetPests: ['Hornet'] }] }],
      });
      const r4 = await PestRiskService.calculatePropertyRisk('p4', 't1');
      expect(r4.primaryTargetPest).toBe('Paper Wasps');
    });
  });

  describe('financeResolvers', () => {
    it('covers all 3 Queries and all 6 Mutations', async () => {
      mockReportExec.mockResolvedValueOnce({ mrr: 500 });
      expect(await financeResolvers.Query.financialReport(null, {}, { user: { tenantId: 't1' } })).toEqual({ mrr: 500 });

      mockPrisma.invoice.findMany.mockResolvedValueOnce([{ id: 'inv1' }]);
      expect(await financeResolvers.Query.invoices(null, { customerId: 'c1' })).toEqual([{ id: 'inv1' }]);

      mockPrisma.quote.findMany.mockResolvedValueOnce([{ id: 'q1' }]);
      expect(await financeResolvers.Query.quotes(null, { customerId: 'c1' })).toEqual([{ id: 'q1' }]);

      mockPrisma.invoice.create.mockResolvedValueOnce({ id: 'inv2' });
      mockPrisma.job.update.mockResolvedValueOnce({});
      expect(await financeResolvers.Mutation.createInvoice(null, { jobId: 'j1', totalAmount: 100 })).toEqual({ id: 'inv2' });

      mockPrisma.invoice.update.mockResolvedValueOnce({ id: 'inv2', status: 'paid' });
      expect(await financeResolvers.Mutation.markInvoicePaid(null, { id: 'inv2' })).toEqual({ id: 'inv2', status: 'paid' });

      mockPrisma.quote.create.mockResolvedValueOnce({ id: 'q2', status: 'draft' });
      expect(await financeResolvers.Mutation.createQuote(null, { customerId: 'c1', propertyId: 'p1', totalAmount: 200 })).toEqual({ id: 'q2', status: 'draft' });

      mockAcceptExec.mockResolvedValueOnce({ quote: { id: 'q2' } });
      mockPrisma.quote.findUnique.mockResolvedValueOnce({ id: 'q2', status: 'accepted' });
      expect(await financeResolvers.Mutation.acceptQuote(null, { id: 'q2' }, { user: { tenantId: 't1' } })).toEqual({ id: 'q2', status: 'accepted' });

      mockPaymentExec.mockResolvedValueOnce({ id: 'pay1' });
      mockPrisma.payment.findUnique.mockResolvedValueOnce({ id: 'pay1', amount: 100 });
      expect(await financeResolvers.Mutation.recordPayment(null, { invoiceId: 'inv2', customerId: 'c1', amount: '100', method: 'CARD' }, { user: { tenantId: 't1' } })).toEqual({ id: 'pay1', amount: 100 });

      expect(await financeResolvers.Mutation.triggerErpSync(null, { provider: 'QBO', resourceId: 'inv2', resourceType: 'INVOICE', payload: {} })).toEqual({ status: 'mock' });
    });
  });
});

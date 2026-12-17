const mPrisma: any = {
  job: { findUnique: jest.fn(), update: jest.fn(), findFirst: jest.fn() },
  customer: { findUnique: jest.fn() },
  invoice: { count: jest.fn() },
  surveyResponse: { findFirst: jest.fn() },
  customerHealthScore: { findMany: jest.fn() },
  territory: { findMany: jest.fn() },
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrisma),
}));

import { isWithinQuietHours } from '../src/domains/comms/NotificationCron';
import { HealthScoreService } from '../src/domains/crm/HealthScoreService';
import { bookingResolvers } from '../src/domains/dispatch/bookingResolvers';
import analyticsRoutes from '../src/domains/analytics/analyticsRoutes';
import { typeDefs } from '../src/typeDefs';

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as any,
    attachmentName: '',
    status(c: number) { this.statusCode = c; return this; },
    header(k: string, v: string) { this.headers[k] = v; return this; },
    attachment(n: string) { this.attachmentName = n; return this; },
    json(b: any) { this.body = b; return this; },
    send(b: any) { this.body = b; return this; },
  };
  return res;
}

describe('GraphQL Phase 7-8 Parity Tests (#19, #20, #21, #25)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.BOOKING_BLACKOUT_DATES;
    delete process.env.BOOKING_MIN_NOTICE_HOURS;
  });

  it('#19 isWithinQuietHours handles overnight quiet windows', () => {
    expect(isWithinQuietHours('22:00', '07:00', new Date('2026-12-15T23:15:00Z'))).toBe(true);
    expect(isWithinQuietHours('22:00', '07:00', new Date('2026-12-15T14:00:00Z'))).toBe(false);
  });

  it('#20 HealthScoreService applies NPS promoter/detractor adjustments', async () => {
    mPrisma.customer.findUnique.mockResolvedValueOnce({ id: 'c1' });
    mPrisma.invoice.count.mockResolvedValueOnce(1);
    mPrisma.job.findFirst.mockResolvedValueOnce({ scheduledStart: new Date() });
    mPrisma.$queryRaw.mockResolvedValueOnce([{ signal: { score: 10, category: 'promoter', adjustment: 5 } }]);
    mPrisma.$transaction.mockImplementationOnce(async (fn: any) =>
      fn({
        $queryRaw: jest.fn(),
        customerHealthScore: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockImplementation(({ data }: any) => data),
        },
      })
    );

    const svc = new HealthScoreService();
    const res = await svc.calculateForCustomer('c1');
    expect(res.score).toBe(90); // 100 - 15 (unpaid) + 5 (promoter)
    expect((res.factors as any).nps).toEqual({ score: 10, category: 'promoter', adjustment: 5 });
  });

  it('#21 bookingResolvers exposes rescheduleBooking & cancelBooking with business rules', async () => {
    expect(typeDefs).toContain('rescheduleBooking');
    expect(typeDefs).toContain('cancelBooking');

    process.env.BOOKING_BLACKOUT_DATES = '2026-12-25';
    await expect(
      bookingResolvers.Mutation.rescheduleBooking(null, { jobId: 'j1', date: '2026-12-25', time: '10:00' })
    ).rejects.toThrow('blackout');

    const farFuture = new Date(Date.now() + 72 * 3600 * 1000);
    mPrisma.job.findUnique.mockResolvedValueOnce({ id: 'j1', status: 'scheduled', scheduledStart: farFuture });
    mPrisma.job.update.mockResolvedValueOnce({ id: 'j1', status: 'scheduled' });
    const resched = await bookingResolvers.Mutation.rescheduleBooking(null, { jobId: 'j1', date: '2026-12-29', time: '10:00' });
    expect(resched.rescheduled).toBe(true);

    mPrisma.job.findUnique.mockResolvedValueOnce({ id: 'j1', status: 'scheduled', scheduledStart: farFuture });
    mPrisma.job.update.mockResolvedValueOnce({ id: 'j1', status: 'cancelled' });
    const cancelled = await bookingResolvers.Mutation.cancelBooking(null, { jobId: 'j1' });
    expect(cancelled.cancelled).toBe(true);
  });

  it('#25 analyticsRoutes /reports/export supports churn and territory CSV', async () => {
    const layer = (analyticsRoutes as any).stack.find((l: any) => l.route?.path === '/reports/export');
    const handler = layer.route.stack[0].handle;

    mPrisma.customerHealthScore.findMany.mockResolvedValueOnce([
      { customerId: 'c1', customer: { name: 'Globex' }, score: 35, riskLevel: 'high', calculatedAt: '2026-12-15' },
    ]);
    const churnRes = mockRes();
    await handler({ query: { type: 'churn', format: 'csv' } } as any, churnRes);
    expect(churnRes.attachmentName).toBe('churn-report.csv');
    expect(churnRes.body).toContain('Globex');

    mPrisma.territory.findMany.mockResolvedValueOnce([
      { name: 'West Zone', isActive: true, quotaTarget: 75000 },
    ]);
    const terrRes = mockRes();
    await handler({ query: { type: 'territory', format: 'csv' } } as any, terrRes);
    expect(terrRes.attachmentName).toBe('territory-report.csv');
    expect(terrRes.body).toContain('West Zone');
  });
});

const mockPrisma: any = {
  $queryRaw: jest.fn(),
  customer: { findMany: jest.fn(), findFirst: jest.fn() },
  user: { findFirst: jest.fn() },
  trainingCourse: { findMany: jest.fn() },
  job: { findMany: jest.fn() },
};

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

const mockTwilioMessagesCreate = jest.fn();
const mockTwilioCallsCreate = jest.fn();
jest.mock('twilio', () =>
  jest.fn(() => ({
    messages: { create: (...a: any[]) => mockTwilioMessagesCreate(...a) },
    calls: { create: (...a: any[]) => mockTwilioCallsCreate(...a) },
  }))
);

const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({
  __esModule: true,
  createTransport: jest.fn(() => ({ sendMail: (...a: any[]) => mockSendMail(...a) })),
  default: {
    createTransport: jest.fn(() => ({ sendMail: (...a: any[]) => mockSendMail(...a) })),
  },
}));

const mockDashboardSummary = jest.fn();
jest.mock('../src/domains/analytics/dashboardService', () => ({
  dashboardSummary: (...a: any[]) => mockDashboardSummary(...a),
}));

import { Invoice } from '../src/domain/billing/entities/Invoice';
import { Quote } from '../src/domain/billing/entities/Quote';
import { Money } from '../src/domain/billing/valueObjects/Money';
import { Customer } from '../src/domain/crm/entities/Customer';
import { Property } from '../src/domain/crm/entities/Property';
import { Address } from '../src/domain/crm/valueObjects/Address';
import { CustomerHealthScoreCalculator } from '../src/domain/crm/services/CustomerHealthScoreCalculator';
import { PhoneNumber } from '../src/domain/crm/valueObjects/PhoneNumber';
import { AgreementSignature } from '../src/domain/sales/valueObjects/AgreementSignature';
import { TerritoryPolygon } from '../src/domain/sales/valueObjects/TerritoryPolygon';
import { GeoCoordinate } from '../src/domain/sales/valueObjects/GeoCoordinate';
import { jobCommand, jobCalendar } from '../src/domains/dispatch/jobService';
import { NotificationService } from '../src/domains/comms/NotificationService';
import { RoutingService } from '../src/domains/dispatch/RoutingService';
import { getCustomers, getCustomer } from '../src/domains/crm/customerController';
import { getCourses, assignCertification } from '../src/domains/hr/hrController';
import analyticsRoutes from '../src/domains/analytics/analyticsRoutes';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: undefined,
    set: jest.fn().mockReturnThis(),
    header: jest.fn().mockReturnThis(),
    attachment: jest.fn().mockReturnThis(),
    status(c: number) { this.statusCode = c; return this; },
    json(b: any) { this.body = b; return this; },
    send(b: any) { this.body = b; return this; },
  };
  return res;
}

describe('GraphQL Wave 26: domain entities, jobService, notifications, routing, controllers, and analyticsRoutes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('covers remaining domain entity and value object branches', () => {
    const inv = new Invoice('inv-1' as any, 't1' as any, 'c1' as any, 'j1' as any, Money.fromDollars(100));
    expect(() => inv.applyPayment(Money.zero())).toThrow('greater than zero');
    inv.applyPayment(Money.fromDollars(100));
    expect(inv.domainEvents).toHaveLength(1);
    inv.clearDomainEvents();
    expect(inv.domainEvents).toHaveLength(0);

    expect(() => new Quote('q0' as any, 't1' as any, 'c1' as any, 'p1' as any, { amountInCents: -10 } as any)).toThrow('negative');
    const q = new Quote('q1' as any, 't1' as any, 'c1' as any, 'p1' as any, Money.fromDollars(50));
    q.accept();
    q.clearDomainEvents();
    expect(q.domainEvents).toHaveLength(0);
    expect(() => q.reject()).toThrow('already accepted');

    const cust = new Customer({ id: 'c1', tenantId: 't1', name: 'Alice' });
    cust.updateName('Alicia');
    expect(cust.name).toBe('Alicia');
    cust.addProperty(new Property('p1', 'c1', new Address('1 Main St', 'Austin', 'TX', '78701')));
    expect(cust.properties).toHaveLength(1);
    cust.clearDomainEvents();
    expect(cust.domainEvents).toHaveLength(0);

    const hs = CustomerHealthScoreCalculator.calculate({
      unpaidInvoicesCount: 0,
      hasActiveContract: true,
      hasRecentContact: false,
      monthsSinceLastJob: null,
    });
    expect(hs.score).toBe(90);

    expect(() => new PhoneNumber('')).toThrow('empty');
    expect(new PhoneNumber('555-123-4567').equals(new PhoneNumber('(555) 123-4567'))).toBe(true);

    expect(() => new AgreementSignature('')).toThrow('empty');
    const sig = new AgreementSignature('<svg/>', 'Bob', new Date('2026-01-01T00:00:00Z'));
    expect(sig.toJSON()).toMatchObject({ signatureSvg: '<svg/>', signerName: 'Bob' });

    const poly = new TerritoryPolygon([new GeoCoordinate(0, 0), [0, 1], { lat: 1, lng: 1 }]);
    expect(poly.coordinates).toHaveLength(3);
    expect(() => new TerritoryPolygon([new GeoCoordinate(0, 0), [0, 1], 'bad' as any])).toThrow('Malformed');
  });

  it('covers jobCommand error mapping and jobCalendar formatting', async () => {
    const actor = { id: 'u1', tenantId: 't1', role: 'ADMIN' };
    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: 'P0404', message: 'ERROR: Missing' } });
    await expect(jobCommand(actor, 'get')).rejects.toMatchObject({ status: 404, message: 'Missing' });

    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: '22P02' } });
    await expect(jobCommand(actor, 'get')).rejects.toMatchObject({ status: 400 });

    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('db'));
    await expect(jobCommand(actor, 'get')).rejects.toMatchObject({ status: 500 });

    const cal = jobCalendar([
      { id: 'j1', purpose: 'return_visit', status: 'in_progress', scheduled_start: '2026-05-01T10:00:00Z', customer: { name: 'Acme' }, property: { address: '1 Main' } },
      { id: 'j2', scheduled_start: null, customer: { name: 'X' }, property: { address: 'Y' } },
    ]);
    expect(cal).toHaveLength(1);
    expect(cal[0].title).toContain('Return visit: Acme');
    expect(cal[0].color).toBe('#f59e0b');
  });

  it('covers NotificationService and RoutingService error paths', async () => {
    const svc = new NotificationService();
    mockTwilioMessagesCreate.mockRejectedValueOnce(new Error('sms fail'));
    await expect(svc.sendSMS('+15551234567', 'hi')).rejects.toThrow('sms fail');

    mockTwilioCallsCreate.mockRejectedValueOnce(new Error('voice fail'));
    await expect(svc.sendRobocall('+15551234567', 'hi')).rejects.toThrow('voice fail');

    mockSendMail.mockRejectedValueOnce(new Error('mail fail'));
    await expect(svc.sendEmail('a@b.com', 'sub', 'txt')).rejects.toThrow('mail fail');

    const origFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValueOnce({ ok: false, statusText: 'Bad Gateway' }) as any;
    const routing = new RoutingService();
    await expect(routing.optimizeRoute([[-89.6, 39.7], [-89.5, 39.8]])).rejects.toThrow('OSRM API error');

    global.fetch = jest.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ code: 'NoTrips' }) }) as any;
    await expect(routing.optimizeRoute([[-89.6, 39.7], [-89.5, 39.8]])).rejects.toThrow('OSRM routing failed');
    global.fetch = origFetch;
  });

  it('covers customerController, hrController, and analyticsRoutes error branches', async () => {
    mockPrisma.customer.findMany.mockRejectedValueOnce(new Error('db'));
    const r1 = makeRes();
    await getCustomers({ user: { tenantId: 't1' } } as any, r1);
    expect(r1.statusCode).toBe(500);

    mockPrisma.customer.findFirst.mockResolvedValueOnce({ id: 'c1', name: 'Alice' });
    const r2 = makeRes();
    await getCustomer({ params: { id: 'c1' }, user: { tenantId: 't1' } } as any, r2);
    expect(r2.body.name).toBe('Alice');

    mockPrisma.customer.findFirst.mockRejectedValueOnce(new Error('db'));
    const r3 = makeRes();
    await getCustomer({ params: { id: 'c1' }, user: { tenantId: 't1' } } as any, r3);
    expect(r3.statusCode).toBe(500);

    mockPrisma.trainingCourse.findMany.mockRejectedValueOnce(new Error('db'));
    const r4 = makeRes();
    await getCourses({ user: { tenantId: 't1' } } as any, r4);
    expect(r4.statusCode).toBe(500);

    mockPrisma.user.findFirst.mockRejectedValueOnce(new Error('db'));
    const r5 = makeRes();
    await assignCertification({ user: { tenantId: 't1' }, body: { userId: 'u1', courseId: 'c1' } } as any, r5);
    expect(r5.statusCode).toBe(500);

    const dashLayer = (analyticsRoutes as any).stack.find((l: any) => l.route?.path === '/dashboard');
    const dashHandler = dashLayer.route.stack[0].handle;
    mockDashboardSummary.mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { status: 401 }));
    const r6 = makeRes();
    await dashHandler({ headers: {} }, r6);
    expect(r6.statusCode).toBe(401);

    const expLayer = (analyticsRoutes as any).stack.find((l: any) => l.route?.path === '/reports/export');
    const expHandler = expLayer.route.stack[0].handle;
    mockPrisma.job.findMany.mockRejectedValueOnce(new Error('db'));
    const r7 = makeRes();
    await expHandler({ query: { entity: 'jobs', format: 'csv' } }, r7);
    expect(r7.statusCode).toBe(500);
  });
});

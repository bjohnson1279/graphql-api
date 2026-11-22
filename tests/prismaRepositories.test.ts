import { PrismaInvoiceRepository } from '../src/infrastructure/billing/PrismaInvoiceRepository';
import { PrismaPaymentRepository } from '../src/infrastructure/billing/PrismaPaymentRepository';
import { PrismaQuoteRepository } from '../src/infrastructure/billing/PrismaQuoteRepository';
import { PrismaCustomerRepository } from '../src/infrastructure/crm/PrismaCustomerRepository';
import { PrismaServiceAgreementRepository } from '../src/infrastructure/sales/PrismaServiceAgreementRepository';
import { PrismaTerritoryRepository } from '../src/infrastructure/sales/PrismaTerritoryRepository';

import { Invoice } from '../src/domain/billing/entities/Invoice';
import { Payment } from '../src/domain/billing/entities/Payment';
import { Quote } from '../src/domain/billing/entities/Quote';
import { Money } from '../src/domain/billing/valueObjects/Money';
import { PaymentMethod } from '../src/domain/billing/valueObjects/PaymentMethod';
import { Customer, EmailAddress, CommunicationPreferences, HealthScore } from '../src/domain/crm';
import { ServiceAgreement } from '../src/domain/sales/entities/ServiceAgreement';
import { Territory } from '../src/domain/sales/entities/Territory';
import { TerritoryPolygon } from '../src/domain/sales/valueObjects/TerritoryPolygon';

describe('Prisma Infrastructure Repositories (GraphQL)', () => {
  it('PrismaInvoiceRepository maps findById, findByJobId, findOutstanding, findAll, and save', async () => {
    const row = {
      id: 'inv-1',
      jobId: 'job-1',
      totalAmount: 200,
      status: 'partially_paid',
      createdAt: new Date('2026-11-01T00:00:00Z'),
      job: { tenantId: 't-1', customerId: 'c-1', customer: { user: { tenantId: 't-1' } } },
      payments: [{ status: 'completed', amount: 75 }],
    };
    const prisma: any = {
      invoice: {
        findFirst: jest.fn().mockResolvedValueOnce(row).mockResolvedValueOnce(null).mockResolvedValueOnce(row),
        findMany: jest.fn().mockResolvedValueOnce([row]).mockResolvedValueOnce([row]),
        upsert: jest.fn().mockResolvedValueOnce({}),
      },
    };

    const repo = new PrismaInvoiceRepository(prisma);
    const inv = await repo.findById('inv-1', 't-1');
    expect(inv?.remainingBalance.toDollars()).toBe(125);
    expect(await repo.findById('missing')).toBeNull();
    expect((await repo.findByJobId('job-1', 't-1'))?.jobId).toBe('job-1');
    expect(await repo.findOutstanding('t-1')).toHaveLength(1);
    expect(await repo.findAll('t-1', 'c-1')).toHaveLength(1);

    await repo.save(new Invoice('inv-1', 't-1', 'c-1', 'job-1', Money.fromDollars(200), Money.fromDollars(75), 'partially_paid'));
    expect(prisma.invoice.upsert).toHaveBeenCalledTimes(1);
  });

  it('PrismaPaymentRepository & PrismaQuoteRepository save and query records', async () => {
    const prisma: any = {
      payment: {
        create: jest.fn().mockResolvedValueOnce({}),
        findMany: jest.fn().mockResolvedValueOnce([
          { id: 'pay-1', customerId: 'c-1', amount: 120, method: 'credit_card', status: 'completed', invoiceId: 'inv-1' },
        ]),
      },
      quote: {
        findFirst: jest.fn().mockResolvedValueOnce({
          id: 'q-1', customerId: 'c-1', propertyId: 'p-1', totalAmount: 350, status: 'sent',
          customer: { user: { tenantId: 't-1' } },
        }),
        findMany: jest.fn().mockResolvedValueOnce([
          { id: 'q-1', customerId: 'c-1', propertyId: 'p-1', totalAmount: 350, status: 'sent', customer: { user: { tenantId: 't-1' } } },
        ]),
        upsert: jest.fn().mockResolvedValueOnce({}),
      },
    };

    const payRepo = new PrismaPaymentRepository(prisma);
    await payRepo.save(new Payment('pay-1', 't-1', 'c-1', Money.fromDollars(120), PaymentMethod.CREDIT_CARD, 'completed', 'inv-1'));
    expect(await payRepo.findAll('t-1', 'c-1')).toHaveLength(1);

    const quoteRepo = new PrismaQuoteRepository(prisma);
    expect((await quoteRepo.findById('q-1', 't-1'))?.totalAmount.toDollars()).toBe(350);
    expect(await quoteRepo.findAll('t-1', 'c-1')).toHaveLength(1);
    await quoteRepo.save(new Quote('q-1', 't-1', 'c-1', 'p-1', Money.fromDollars(350), 'sent'));
    expect(prisma.quote.upsert).toHaveBeenCalledTimes(1);
  });

  it('PrismaCustomerRepository, PrismaServiceAgreementRepository, and PrismaTerritoryRepository map domain objects', async () => {
    const custRow = {
      id: 'c-1',
      name: 'Alice',
      userId: 'u-1',
      user: { tenantId: 't-1', email: 'alice@example.com' },
      phones: [{ phoneNumber: '+15551234567' }],
      emails: [],
      properties: [{ id: 'p-1', customerId: 'c-1', address: '123 Main St', city: 'Austin', state: 'TX', zipCode: '78701' }],
      NotificationPreference: { smsEnabled: true, emailEnabled: true, voiceEnabled: false, pushEnabled: true },
      healthScore: [{ score: 92, factors: {}, calculatedAt: new Date('2026-11-01T00:00:00Z') }],
      createdAt: new Date('2026-10-01T00:00:00Z'),
    };
    const agrRow = {
      id: 'agr-1', tenantId: 't-1', customerId: 'c-1', propertyId: 'p-1', cadence: 'MONTHLY',
      recurringAmount: 149, startDate: new Date('2026-12-01T00:00:00Z'), status: 'signed',
      signatureSvg: '<svg>sig</svg>', signedAt: new Date('2026-11-20T00:00:00Z'), pdfUrl: '/uploads/agr-1.pdf', contractId: 'sc-1',
    };
    const terrRow = {
      id: 'terr-1', tenantId: 't-1', name: 'North Zone', description: 'Suburbs', assignedRepId: 'u-1', color: '#3b82f6',
      polygonCoordinates: [{ lat: 34.0, lng: -118.0 }, { lat: 34.1, lng: -118.0 }, { lat: 34.1, lng: -118.1 }],
      quotaTarget: 10000, isActive: true,
    };

    const prisma: any = {
      customer: {
        findFirst: jest.fn().mockResolvedValueOnce(custRow),
        findMany: jest.fn().mockResolvedValueOnce([custRow]),
        update: jest.fn().mockResolvedValueOnce({}),
      },
      notificationPreference: { upsert: jest.fn().mockResolvedValueOnce({}) },
      customerHealthScore: { create: jest.fn().mockResolvedValueOnce({}) },
      serviceAgreement: {
        findFirst: jest.fn().mockResolvedValueOnce(agrRow),
        findMany: jest.fn().mockResolvedValueOnce([agrRow]),
        upsert: jest.fn().mockResolvedValueOnce({}),
      },
      territory: {
        findFirst: jest.fn().mockResolvedValueOnce(terrRow),
        findMany: jest.fn().mockResolvedValueOnce([terrRow]),
        upsert: jest.fn().mockResolvedValueOnce({}),
      },
    };

    const custRepo = new PrismaCustomerRepository(prisma);
    expect((await custRepo.findById('c-1', 't-1'))?.name).toBe('Alice');
    expect(await custRepo.findAll('t-1')).toHaveLength(1);
    await custRepo.save(
      new Customer({
        id: 'c-1', tenantId: 't-1', name: 'Alice', email: new EmailAddress('alice@example.com'),
        preferences: new CommunicationPreferences({ smsEnabled: true, emailEnabled: true }),
        healthScore: new HealthScore(90, {}),
      })
    );

    const agrRepo = new PrismaServiceAgreementRepository(prisma);
    expect((await agrRepo.findById('agr-1', 't-1'))?.status).toBe('signed');
    expect(await agrRepo.findAll('t-1', 'c-1')).toHaveLength(1);
    await agrRepo.save(
      new ServiceAgreement({
        id: 'agr-1', tenantId: 't-1', customerId: 'c-1', propertyId: 'p-1',
        cadence: 'MONTHLY', recurringAmount: Money.fromDollars(149), startDate: new Date('2026-12-01T00:00:00Z'),
      })
    );

    const terrRepo = new PrismaTerritoryRepository(prisma);
    expect((await terrRepo.findById('terr-1', 't-1'))?.name).toBe('North Zone');
    expect(await terrRepo.findAll('t-1')).toHaveLength(1);
    await terrRepo.save(
      new Territory({
        id: 'terr-1', tenantId: 't-1', name: 'North Zone',
        polygon: new TerritoryPolygon([{ lat: 34.0, lng: -118.0 }, { lat: 34.1, lng: -118.0 }, { lat: 34.1, lng: -118.1 }]),
        quotaTarget: Money.fromDollars(10000),
      })
    );
  });
});

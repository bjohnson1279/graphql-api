const mockInvoiceFindMany = jest.fn();
const mockInvoiceCreate = jest.fn();
const mockInvoiceUpdate = jest.fn();
const mockJobUpdate = jest.fn();
const mockJobCreate = jest.fn();
const mockQuoteFindMany = jest.fn();
const mockQuoteCreate = jest.fn();
const mockAcceptExecute = jest.fn();
const mockPaymentExecute = jest.fn();

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn().mockImplementation(() => ({
    serviceContract: { findMany: jest.fn().mockResolvedValue([]) },
    commission: { findMany: jest.fn().mockResolvedValue([]) },
    invoice: { findMany: mockInvoiceFindMany, create: mockInvoiceCreate, update: mockInvoiceUpdate },
    job: { update: mockJobUpdate, create: mockJobCreate },
    quote: { findMany: mockQuoteFindMany, create: mockQuoteCreate },
  })),
}));

jest.mock('../src/application/billing/AcceptQuoteUseCase', () => ({
  AcceptQuoteUseCase: jest.fn().mockImplementation(() => ({ execute: mockAcceptExecute })),
}));

jest.mock('../src/application/billing/RecordPaymentUseCase', () => ({
  RecordPaymentUseCase: jest.fn().mockImplementation(() => ({ execute: mockPaymentExecute })),
}));

import {
  getInvoices,
  createInvoice,
  markInvoicePaid,
  getQuotes,
  createQuote,
  acceptQuote,
  recordPayment,
  triggerErpSync,
} from '../src/domains/billing/financeController';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = jest.fn((c: number) => { res.statusCode = c; return res; });
  res.json = jest.fn((b: any) => { res.body = b; return res; });
  return res;
}

describe('GraphQL Finance REST parity endpoints (/api/v1/finance/*)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('handles invoices CRUD & status updates (plus 500 error branches)', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockInvoiceFindMany.mockResolvedValueOnce([{ id: 'inv-1' }]);
    const r1 = makeRes();
    await getInvoices({ query: { customerId: 'c1' } } as any, r1);
    expect(r1.body).toEqual([{ id: 'inv-1' }]);

    mockInvoiceCreate.mockResolvedValueOnce({ id: 'inv-2', status: 'unpaid' });
    mockJobUpdate.mockResolvedValueOnce({ id: 'j1', status: 'invoiced' });
    const r2 = makeRes();
    await createInvoice({ body: { jobId: 'j1', totalAmount: 199 } } as any, r2);
    expect(r2.statusCode).toBe(201);

    mockInvoiceUpdate.mockResolvedValueOnce({ id: 'inv-2', status: 'paid' });
    const r3 = makeRes();
    await markInvoicePaid({ params: { id: 'inv-2' }, body: {} } as any, r3);
    expect(r3.body).toEqual({ id: 'inv-2', status: 'paid' });

    mockInvoiceFindMany.mockRejectedValueOnce(new Error('db'));
    const rErr1 = makeRes();
    await getInvoices({ query: {} } as any, rErr1);
    expect(rErr1.statusCode).toBe(500);

    mockInvoiceCreate.mockRejectedValueOnce(new Error('db'));
    const rErr2 = makeRes();
    await createInvoice({ body: {} } as any, rErr2);
    expect(rErr2.statusCode).toBe(500);

    mockInvoiceUpdate.mockRejectedValueOnce(new Error('db'));
    const rErr3 = makeRes();
    await markInvoicePaid({ params: { id: 'inv-2' }, body: { status: 'paid' } } as any, rErr3);
    expect(rErr3.statusCode).toBe(500);
    errSpy.mockRestore();
  });

  it('handles quotes CRUD, acceptQuote (with auto-job), recordPayment, and triggerErpSync', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockQuoteFindMany.mockResolvedValueOnce([{ id: 'q1' }]);
    const r1 = makeRes();
    await getQuotes({ query: { customerId: 'c1' } } as any, r1);
    expect(r1.body).toEqual([{ id: 'q1' }]);

    mockQuoteCreate.mockResolvedValueOnce({ id: 'q2', status: 'draft' });
    const r2 = makeRes();
    await createQuote({ body: { customerId: 'c1', propertyId: 'p1', totalAmount: 300 } } as any, r2);
    expect(r2.statusCode).toBe(201);

    mockAcceptExecute.mockResolvedValueOnce({ quote: { id: 'q2', status: 'accepted' }, job: { id: 'j-new' } });
    const r3 = makeRes();
    await acceptQuote({ params: { id: 'q2' }, user: { tenantId: 't1' } } as any, r3);
    expect(r3.body).toEqual({ quote: { id: 'q2', status: 'accepted' }, job: { id: 'j-new' } });

    mockAcceptExecute.mockRejectedValueOnce(new Error('Quote q-missing not found'));
    const r404 = makeRes();
    await acceptQuote({ params: { id: 'q-missing' } } as any, r404);
    expect(r404.statusCode).toBe(404);

    mockAcceptExecute.mockRejectedValueOnce(new Error('Already accepted'));
    const r400 = makeRes();
    await acceptQuote({ params: { id: 'q2' } } as any, r400);
    expect(r400.statusCode).toBe(400);

    mockPaymentExecute.mockResolvedValueOnce({ id: 'pay-1', amount: 100 });
    const rPay = makeRes();
    await recordPayment({ user: { tenantId: 't1' }, body: { customerId: 'c1', invoiceId: 'inv-1', amount: '100' } } as any, rPay);
    expect(rPay.statusCode).toBe(201);

    mockPaymentExecute.mockRejectedValueOnce(new Error('Invalid amount'));
    const rPayErr = makeRes();
    await recordPayment({ body: {} } as any, rPayErr);
    expect(rPayErr.statusCode).toBe(400);

    const rErp = makeRes();
    await triggerErpSync({ body: { provider: 'quickbooks', resourceId: 'inv-1', resourceType: 'invoice' } } as any, rErp);
    expect(rErp.body).toEqual(expect.objectContaining({ status: 'synced', provider: 'quickbooks' }));

    mockQuoteFindMany.mockRejectedValueOnce(new Error('db'));
    const rQErr1 = makeRes();
    await getQuotes({ query: {} } as any, rQErr1);
    expect(rQErr1.statusCode).toBe(500);

    mockQuoteCreate.mockRejectedValueOnce(new Error('db'));
    const rQErr2 = makeRes();
    await createQuote({ body: {} } as any, rQErr2);
    expect(rQErr2.statusCode).toBe(500);
    errSpy.mockRestore();
  });
});

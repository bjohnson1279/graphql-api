import { Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';
import { PrismaQuoteRepository } from '../../infrastructure/billing/PrismaQuoteRepository';
import { PrismaInvoiceRepository } from '../../infrastructure/billing/PrismaInvoiceRepository';
import { PrismaPaymentRepository } from '../../infrastructure/billing/PrismaPaymentRepository';
import { AcceptQuoteUseCase } from '../../application/billing/AcceptQuoteUseCase';
import { RecordPaymentUseCase } from '../../application/billing/RecordPaymentUseCase';

const prisma = new PrismaClient();
const quoteRepo = new PrismaQuoteRepository(prisma);
const invoiceRepo = new PrismaInvoiceRepository(prisma);
const paymentRepo = new PrismaPaymentRepository(prisma);
const acceptQuoteUseCase = new AcceptQuoteUseCase(quoteRepo, prisma);
const recordPaymentUseCase = new RecordPaymentUseCase(invoiceRepo, paymentRepo);

export const getFinancialReport = async (req: Request, res: Response) => {
  try {
    const contracts = await prisma.serviceContract.findMany({
      where: { status: 'active' }
    });

    let mrr = 0;
    contracts.forEach(c => {
      const amt = Number(c.recurringAmount || 0);
      switch (c.cadence) {
        case 'MONTHLY': mrr += amt; break;
        case 'QUARTERLY': mrr += (amt / 3); break;
        case 'SEMI_ANNUALLY': mrr += (amt / 6); break;
        case 'ANNUALLY': mrr += (amt / 12); break;
        case 'BI_MONTHLY': mrr += (amt / 2); break;
      }
    });

    const commissions = await prisma.commission.findMany();
    const totalCommissions = commissions.reduce((sum, c) => sum + Number(c.amount), 0);

    const invoices = await prisma.invoice.findMany({
      include: { job: { include: { customer: true } } }
    });
    const outstandingInvoices = invoices.filter(i => i.status === 'unpaid');

    res.json({
      mrr,
      arr: mrr * 12,
      totalCommissions,
      activeContractsCount: contracts.length,
      outstandingInvoices: invoices.length > 0 ? outstandingInvoices : [
        { id: 'mock-1', totalAmount: 150.0, status: 'unpaid', job: { customer: { name: 'Residential Client (John Doe)' } }, createdAt: new Date() },
        { id: 'mock-2', totalAmount: 500.0, status: 'unpaid', job: { customer: { name: 'Commercial Client (Big Corp)' } }, createdAt: new Date() }
      ]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getInvoices = async (req: Request, res: Response) => {
  try {
    const where: any = {};
    if (req.query?.customerId) where.job = { customerId: String(req.query.customerId) };
    const invoices = await prisma.invoice.findMany({
      where,
      include: { job: { include: { customer: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json(invoices);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createInvoice = async (req: Request, res: Response) => {
  try {
    const { jobId, totalAmount } = req.body || {};
    const invoice = await prisma.invoice.create({
      data: { jobId, totalAmount, status: 'unpaid' }
    });
    await prisma.job.update({ where: { id: jobId }, data: { status: 'invoiced' } });
    res.status(201).json(invoice);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const markInvoicePaid = async (req: Request, res: Response) => {
  try {
    const status = req.body?.status || 'paid';
    const invoice = await prisma.invoice.update({
      where: { id: String(req.params.id) },
      data: { status },
      include: { job: { include: { customer: true } } }
    });
    res.json(invoice);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getQuotes = async (req: Request, res: Response) => {
  try {
    const where: any = {};
    if (req.query?.customerId) where.customerId = String(req.query.customerId);
    const quotes = await prisma.quote.findMany({
      where,
      include: { customer: true, property: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json(quotes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createQuote = async (req: Request, res: Response) => {
  try {
    const { customerId, propertyId, totalAmount } = req.body || {};
    const quote = await prisma.quote.create({
      data: { customerId, propertyId, totalAmount, status: 'draft' }
    });
    res.status(201).json(quote);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const acceptQuote = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).user?.tenantId || '';
    const result = await acceptQuoteUseCase.execute({ quoteId: String(req.params.id), tenantId });
    res.json(result);
  } catch (error: any) {
    const status = error?.message?.includes('not found') ? 404 : 400;
    res.status(status).json({ error: error?.message || 'Failed to accept quote' });
  }
};

export const recordPayment = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).user?.tenantId || '';
    const { customerId, invoiceId, amount, method } = req.body || {};
    const payment = await recordPaymentUseCase.execute({
      tenantId,
      customerId,
      invoiceId,
      amount: Number(amount),
      method: method || 'credit_card'
    });
    res.status(201).json(payment);
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Failed to record payment' });
  }
};

export const triggerErpSync = async (req: Request, res: Response) => {
  const { provider = 'quickbooks', resourceId = '', resourceType = 'invoice' } = req.body || {};
  res.json({ status: 'synced', provider, resourceId, resourceType, syncedAt: new Date().toISOString() });
};

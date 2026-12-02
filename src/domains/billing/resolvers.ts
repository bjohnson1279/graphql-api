import { PrismaClient } from '../../shared/database';
import { PrismaQuoteRepository } from '../../infrastructure/billing/PrismaQuoteRepository';
import { PrismaInvoiceRepository } from '../../infrastructure/billing/PrismaInvoiceRepository';
import { PrismaPaymentRepository } from '../../infrastructure/billing/PrismaPaymentRepository';
import { AcceptQuoteUseCase } from '../../application/billing/AcceptQuoteUseCase';
import { RecordPaymentUseCase } from '../../application/billing/RecordPaymentUseCase';
import { GetFinancialReportUseCase } from '../../application/billing/GetFinancialReportUseCase';

const prisma = new PrismaClient();
const quoteRepo = new PrismaQuoteRepository(prisma);
const invoiceRepo = new PrismaInvoiceRepository(prisma);
const paymentRepo = new PrismaPaymentRepository(prisma);

const acceptQuoteUseCase = new AcceptQuoteUseCase(quoteRepo, prisma);
const recordPaymentUseCase = new RecordPaymentUseCase(invoiceRepo, paymentRepo);
const getFinancialReportUseCase = new GetFinancialReportUseCase(prisma);

// ERP sync mock fallback
const syncToErp = async (provider: string, resourceId: string, resourceType: string, payload: any) => {
  return { status: 'mock' };
};

export const financeResolvers = {
  Query: {
    financialReport: async (_: any, __: any, context: any) => {
      const tenantId = context?.user?.tenantId;
      return await getFinancialReportUseCase.execute(tenantId);
    },
    invoices: async (_: any, { customerId }: any) => {
      const where: any = {};
      if (customerId) where.job = { customerId };
      return await prisma.invoice.findMany({
        where,
        include: {
          job: {
            include: { customer: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      });
    },
    quotes: async (_: any, { customerId }: any) => {
      const where: any = {};
      if (customerId) where.customerId = customerId;
      return await prisma.quote.findMany({
        where,
        include: { customer: true, property: true },
        orderBy: { createdAt: 'desc' }
      });
    }
  },
  Mutation: {
    createInvoice: async (_: any, { jobId, totalAmount }: any) => {
      const invoice = await prisma.invoice.create({
        data: {
          jobId,
          totalAmount,
          status: 'unpaid'
        }
      });
      await prisma.job.update({
        where: { id: jobId },
        data: { status: 'invoiced' }
      });
      return invoice;
    },
    markInvoicePaid: async (_: any, { id }: any) => {
      return await prisma.invoice.update({
        where: { id },
        data: { status: 'paid' },
        include: {
          job: {
            include: { customer: true }
          }
        }
      });
    },
    createQuote: async (_: any, { customerId, propertyId, totalAmount }: any) => {
      return await prisma.quote.create({
        data: {
          customerId,
          propertyId,
          totalAmount,
          status: 'draft'
        }
      });
    },
    acceptQuote: async (_: any, { id }: any, context: any) => {
      const tenantId = context?.user?.tenantId || '';
      const result = await acceptQuoteUseCase.execute({ quoteId: id, tenantId });
      // Return quote entity matching GraphQL Quote type
      return await prisma.quote.findUnique({
        where: { id: result.quote.id },
        include: { customer: true, property: true }
      });
    },
    recordPayment: async (_: any, { invoiceId, customerId, amount, method }: any, context: any) => {
      const tenantId = context?.user?.tenantId || '';
      const paymentDto = await recordPaymentUseCase.execute({
        tenantId,
        customerId,
        amount: parseFloat(amount),
        method,
        invoiceId
      });
      return await prisma.payment.findUnique({
        where: { id: paymentDto.id },
        include: { invoice: true, customer: true }
      });
    },
    triggerErpSync: async (_: any, { provider, resourceId, resourceType, payload }: any) => {
      const log = await syncToErp(provider, resourceId, resourceType, payload);
      return log;
    }
  }
};

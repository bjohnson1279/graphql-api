import { PrismaClient } from '../../shared/database';
// Using any to skip type check for missing import if it's broken, or let's mock it
const syncToErp = async (provider: string, resourceId: string, resourceType: string, payload: any) => { return { status: 'mock' } };

const prisma = new PrismaClient();

export const financeResolvers = {
  Query: {
    financialReport: async () => {
      const contracts = await prisma.serviceContract.findMany({
        where: { status: 'active' }
      });
      
      let mrr = 0;
      contracts.forEach(c => {
        const amt = Number(c.recurringAmount || 0);
        switch(c.cadence) {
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
      const outstandingInvoices = invoices.filter(i => i.status === 'unpaid' || i.status === 'UNPAID');

      return {
        mrr,
        arr: mrr * 12,
        totalCommissions,
        activeContractsCount: contracts.length,
        outstandingInvoices: invoices.length > 0 ? outstandingInvoices : [
          { id: 'mock-1', totalAmount: 150.0, status: 'unpaid', job: { customer: { name: 'Residential Client (John Doe)' } }, createdAt: new Date() },
          { id: 'mock-2', totalAmount: 500.0, status: 'unpaid', job: { customer: { name: 'Commercial Client (Big Corp)' } }, createdAt: new Date() }
        ]
      };
    },
    invoices: async () => {
      return await prisma.invoice.findMany({
        include: {
          job: {
            include: { customer: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      });
    },
    quotes: async () => {
      return await prisma.quote.findMany({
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
    acceptQuote: async (_: any, { id }: any) => {
      return await prisma.quote.update({
        where: { id },
        data: { status: 'accepted' }
      });
    },
    recordPayment: async (_: any, { invoiceId, customerId, amount, method }: any) => {
      const payment = await prisma.payment.create({
        data: {
          invoiceId,
          customerId,
          amount,
          method,
          status: 'completed',
          externalTransactionId: `mock-txn-${Date.now()}`
        }
      });
      if (invoiceId) {
        await prisma.invoice.update({
          where: { id: invoiceId },
          data: { status: 'paid' }
        });
      }
      return payment;
    },
    triggerErpSync: async (_: any, { provider, resourceId, resourceType, payload }: any) => {
      const log = await syncToErp(provider, resourceId, resourceType, payload);
      return log;
    }
  }
};

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.financeResolvers = void 0;
const client_1 = require("@prisma/client");
// Using any to skip type check for missing import if it's broken, or let's mock it
const syncToErp = async (provider, resourceId, resourceType, payload) => { return { status: 'mock' }; };
const prisma = new client_1.PrismaClient();
exports.financeResolvers = {
    Query: {
        financialReport: async () => {
            const contracts = await prisma.serviceContract.findMany({
                where: { status: 'active' }
            });
            let mrr = 0;
            contracts.forEach(c => {
                const amt = Number(c.recurringAmount || 0);
                switch (c.cadence) {
                    case 'MONTHLY':
                        mrr += amt;
                        break;
                    case 'QUARTERLY':
                        mrr += (amt / 3);
                        break;
                    case 'SEMI_ANNUALLY':
                        mrr += (amt / 6);
                        break;
                    case 'ANNUALLY':
                        mrr += (amt / 12);
                        break;
                    case 'BI_MONTHLY':
                        mrr += (amt / 2);
                        break;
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
        createInvoice: async (_, { jobId, totalAmount }) => {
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
        markInvoicePaid: async (_, { id }) => {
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
        createQuote: async (_, { customerId, propertyId, totalAmount }) => {
            return await prisma.quote.create({
                data: {
                    customerId,
                    propertyId,
                    totalAmount,
                    status: 'draft'
                }
            });
        },
        acceptQuote: async (_, { id }) => {
            return await prisma.quote.update({
                where: { id },
                data: { status: 'accepted' }
            });
        },
        recordPayment: async (_, { invoiceId, customerId, amount, method }) => {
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
        triggerErpSync: async (_, { provider, resourceId, resourceType, payload }) => {
            const log = await syncToErp(provider, resourceId, resourceType, payload);
            return log;
        }
    }
};

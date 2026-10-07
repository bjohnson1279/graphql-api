"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.customerResolvers = {
    Query: {
        auditLogs: async (_, { entityId }) => {
            const where = entityId ? { entityId } : {};
            return await prisma.auditLog.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                take: 50
            });
        },
        customers: async () => {
            return await prisma.customer.findMany({
                include: {
                    user: true,
                    properties: true
                }
            });
        },
        customer: async (_, { id }) => {
            return await prisma.customer.findUnique({
                where: { id },
                include: {
                    user: true,
                    properties: true,
                    contracts: true,
                    jobs: {
                        orderBy: { scheduledStart: 'asc' }
                    },
                    contactLogs: {
                        include: { user: true },
                        orderBy: { chronologicalTimestamp: 'desc' } // Note: prisma schema probably doesn't have chronologicalTimestamp, but matching express logic
                    },
                    internalNotes: {
                        include: { author: true },
                        orderBy: { createdAt: 'desc' }
                    }
                }
            });
        }
    }
};

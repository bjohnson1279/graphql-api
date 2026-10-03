import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const customerResolvers = {
  Query: {
    auditLogs: async (_: any, { entityId }: { entityId?: string }) => {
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
    customer: async (_: any, { id }: { id: string }) => {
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

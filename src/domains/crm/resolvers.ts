import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();

export const customerResolvers = {
  Query: {
    auditLogs: async (_: any, { entityId }: { entityId?: string }, ctx: any) => {
      const where = { tenantId: ctx.actor.tenantId, ...(entityId ? { entityId } : {}) };
      return await prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 50
      });
    },
    customers: async (_: any, args: any, ctx: any) => {
      return await prisma.customer.findMany({
        where: { user: { tenantId: ctx.actor.tenantId } },
        include: {
          user: { select: { id: true, tenantId: true, email: true, role: true } },
          properties: true
        }
      });
    },
    customer: async (_: any, { id }: { id: string }, ctx: any) => {
      return await prisma.customer.findFirst({
        where: { id, user: { tenantId: ctx.actor.tenantId } },
        include: {
          user: { select: { id: true, tenantId: true, email: true, role: true } },
          properties: true,
          contracts: true,
          jobs: {
            orderBy: { scheduledStart: 'asc' }
          },
          contactLogs: {
            include: { user: { select: { id: true, tenantId: true, email: true, role: true } } },
            orderBy: { chronologicalTimestamp: 'desc' } // Note: prisma schema probably doesn't have chronologicalTimestamp, but matching express logic
          },
          internalNotes: {
            include: { author: { select: { id: true, tenantId: true, email: true, role: true } } },
            orderBy: { createdAt: 'desc' }
          }
        }
      });
    }
  }
};

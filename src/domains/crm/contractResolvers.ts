import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();

export const contractResolvers = {
  Query: {
    serviceContracts: async (_: any, args: { customerId?: string }, context: any) => {
      const where = { tenantId: context.actor.tenantId, ...(args.customerId ? { customerId: args.customerId } : {}) };
      return prisma.serviceContract.findMany({ where });
    },
  },
};

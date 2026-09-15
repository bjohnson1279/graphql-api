import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const contractResolvers = {
  Query: {
    serviceContracts: async (_: any, args: { customerId?: string }) => {
      const where = args.customerId ? { customerId: args.customerId } : {};
      return prisma.serviceContract.findMany({ where });
    },
  },
};

import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();

export const commissionResolvers = {
  Query: {
    commissions: async (_: any, args: { salesRepId?: string }) => {
      const where = args.salesRepId ? { salesRepId: args.salesRepId } : {};
      return prisma.commission.findMany({ where });
    },
  },
};

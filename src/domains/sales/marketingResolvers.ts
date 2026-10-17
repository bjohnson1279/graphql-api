import { PrismaClient } from '../../shared/database';
const prisma = new PrismaClient();

export const marketingResolvers = {
  Query: {
    campaigns: async (_: any, __: any, context: any) => {
      return prisma.campaign.findMany({
        where: { tenantId: context.tenantId },
      });
    },
    campaign: async (_: any, { id }: { id: string }, context: any) => {
      return prisma.campaign.findUnique({
        where: { id, tenantId: context.tenantId },
      });
    },
  },
  Mutation: {
    createCampaign: async (_: any, args: any, context: any) => {
      return prisma.campaign.create({
        data: {
          tenantId: context.tenantId,
          name: args.name,
          status: 'draft',
          budget: args.budget,
          startDate: args.startDate,
          endDate: args.endDate,
        },
      });
    },
  },
};

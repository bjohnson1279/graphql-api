import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();

export const canvassResolvers = {
  Query: {
    canvassPins: async () => {
      return await prisma.canvassPin.findMany({
        include: {
          salesRep: true
        }
      });
    }
  },
  Mutation: {
    createCanvassPin: async (_: any, { salesRepId, lat, lng, status }: any) => {
      return await prisma.canvassPin.create({
        data: {
          salesRepId,
          lat,
          lng,
          status,
          tenantId: '00000000-0000-0000-0000-000000000000'
        }
      });
    },
    logContact: async (_: any, { customerId, channel, direction, summary }: any) => {
      return await prisma.contactLog.create({
        data: {
          customerId,
          channel,
          direction,
          summary,
          userId: '00000000-0000-0000-0000-000000000000', // placeholder for current user
          tenantId: '00000000-0000-0000-0000-000000000000'
        }
      });
    }
  }
};

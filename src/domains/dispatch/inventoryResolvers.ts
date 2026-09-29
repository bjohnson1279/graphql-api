import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

export const inventoryResolvers = {
  Query: {
    inventoryItems: async (_: any, __: any, context: any) => {
      return prisma.inventoryItem.findMany({
        where: { tenantId: context.tenantId },
      });
    },
    inventoryItem: async (_: any, { id }: { id: string }, context: any) => {
      return prisma.inventoryItem.findUnique({
        where: { id, tenantId: context.tenantId },
      });
    },
    purchaseOrders: async (_: any, __: any, context: any) => {
      return prisma.purchaseOrder.findMany({
        where: { tenantId: context.tenantId },
        include: { item: true }
      });
    },
  },
  Mutation: {
    createInventoryItem: async (_: any, args: any, context: any) => {
      return prisma.inventoryItem.create({
        data: {
          tenantId: context.tenantId,
          name: args.name,
          sku: args.sku,
          quantity: args.quantity || 0,
          minimumThreshold: args.minimumThreshold || 10,
          unitCost: args.unitCost,
          location: args.location,
        },
      });
    },
    updateInventoryQuantity: async (_: any, { id, quantityDelta }: { id: string, quantityDelta: number }, context: any) => {
      return prisma.inventoryItem.update({
        where: { id },
        data: {
          quantity: { increment: quantityDelta }
        }
      });
    },
    createPurchaseOrder: async (_: any, args: any, context: any) => {
      return prisma.purchaseOrder.create({
        data: {
          tenantId: context.tenantId,
          itemId: args.itemId,
          quantity: args.quantity,
          status: 'draft',
          expectedDeliveryDate: args.expectedDeliveryDate,
        },
      });
    },
  },
  PurchaseOrder: {
    item: async (parent: any) => {
      if (parent.item) return parent.item;
      return prisma.inventoryItem.findUnique({ where: { id: parent.itemId } });
    }
  }
};

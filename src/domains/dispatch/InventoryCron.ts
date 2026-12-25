import cron from '../../shared/scheduler';
import { PrismaClient } from '../../shared/database';
import { NotificationService } from '../comms/NotificationService';

const prisma = new PrismaClient();
const notificationService = new NotificationService();

export async function runLowStockInventory() {
  console.log('Running low stock inventory cron...');
  try {
      const allItems = await prisma.inventoryItem.findMany({
        include: { tenant: true },
      });
      const lowStockItems = allItems.filter(item => item.quantity <= item.minimumThreshold);

      for (const item of lowStockItems) {
        const existingPo = await prisma.purchaseOrder.findFirst({
          where: {
            itemId: item.id,
            status: { in: ['draft', 'ordered'] },
          },
        });

        if (!existingPo) {
          const suggestedQuantity = Math.max(item.minimumThreshold * 2, 10);

          await prisma.purchaseOrder.create({
            data: {
              tenantId: item.tenantId,
              itemId: item.id,
              quantity: suggestedQuantity,
              status: 'draft',
            },
          });

          const adminUsers = await prisma.user.findMany({
            where: { tenantId: item.tenantId, role: 'SUPER_ADMIN' },
          });

          for (const admin of adminUsers) {
            await notificationService.sendEmail(
              admin.email,
              `Low Stock Alert: ${item.name}`,
              `The inventory for ${item.name} (SKU: ${item.sku}) has fallen to ${item.quantity}. A draft purchase order for ${suggestedQuantity} units has been created.`
            );
          }
        }
      }
    } catch (error) {
      console.error('Error in inventory cron:', error);
    }
}

export function startInventoryCron() {
  cron.schedule('0 6 * * *', runLowStockInventory);
}

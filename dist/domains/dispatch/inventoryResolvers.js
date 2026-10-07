"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inventoryResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.inventoryResolvers = {
    Query: {
        inventoryItems: async (_, __, context) => {
            const where = {};
            if (context?.tenantId)
                where.tenantId = context.tenantId;
            return prisma.inventoryItem.findMany({ where });
        },
        inventoryItem: async (_, { id }, context) => {
            const where = { id };
            if (context?.tenantId)
                where.tenantId = context.tenantId;
            return prisma.inventoryItem.findFirst({ where });
        },
        purchaseOrders: async (_, __, context) => {
            const where = {};
            if (context?.tenantId)
                where.tenantId = context.tenantId;
            return prisma.purchaseOrder.findMany({
                where,
                include: { item: true }
            });
        },
        chemicalLogs: async (_, { jobId, technicianId }) => {
            const where = {};
            if (jobId)
                where.jobId = jobId;
            if (technicianId)
                where.technicianId = technicianId;
            return prisma.chemicalApplicationLog.findMany({
                where,
                orderBy: { appliedAt: 'desc' },
                include: {
                    job: true,
                    technician: true,
                    inventoryItem: true,
                },
            });
        },
        epaReport: async (_, { startDate, endDate, chemicalName }) => {
            const where = {};
            if (startDate || endDate) {
                where.appliedAt = {};
                if (startDate)
                    where.appliedAt.gte = new Date(startDate);
                if (endDate)
                    where.appliedAt.lte = new Date(endDate);
            }
            if (chemicalName) {
                where.chemicalName = { contains: chemicalName, mode: 'insensitive' };
            }
            const logs = await prisma.chemicalApplicationLog.findMany({
                where,
                include: {
                    job: true,
                    technician: true,
                    inventoryItem: true,
                },
                orderBy: { appliedAt: 'desc' },
            });
            const summaryMap = new Map();
            for (const log of logs) {
                const key = `${log.chemicalName}___${log.epaRegistrationNo || 'N/A'}`;
                if (!summaryMap.has(key)) {
                    summaryMap.set(key, {
                        chemicalName: log.chemicalName,
                        epaRegistrationNo: log.epaRegistrationNo || 'Pending / Unregistered',
                        totalQuantity: 0,
                        unit: log.unit,
                        applicationCount: 0,
                        targetPests: new Set(),
                    });
                }
                const item = summaryMap.get(key);
                item.totalQuantity += Number(log.quantityUsed);
                item.applicationCount += 1;
                if (log.targetPests) {
                    if (Array.isArray(log.targetPests)) {
                        log.targetPests.forEach((p) => {
                            if (p)
                                item.targetPests.add(String(p));
                        });
                    }
                    else if (typeof log.targetPests === 'string') {
                        log.targetPests.split(',').map((p) => p.trim()).forEach((p) => {
                            if (p)
                                item.targetPests.add(p);
                        });
                    }
                }
            }
            const summary = Array.from(summaryMap.values()).map(s => ({
                chemicalName: s.chemicalName,
                epaRegistrationNo: s.epaRegistrationNo,
                totalQuantity: Math.round(s.totalQuantity * 100) / 100,
                unit: s.unit,
                applicationCount: s.applicationCount,
                targetPests: Array.from(s.targetPests),
            }));
            return {
                totalApplications: logs.length,
                summary,
                records: logs,
            };
        },
    },
    Mutation: {
        createInventoryItem: async (_, args, context) => {
            return prisma.inventoryItem.create({
                data: {
                    tenantId: context?.tenantId || '00000000-0000-0000-0000-000000000001',
                    name: args.name,
                    sku: args.sku,
                    quantity: args.quantity || 0,
                    minimumThreshold: args.minimumThreshold || 10,
                    unitCost: args.unitCost,
                    location: args.location,
                },
            });
        },
        updateInventoryQuantity: async (_, { id, quantityDelta }) => {
            return prisma.inventoryItem.update({
                where: { id },
                data: {
                    quantity: { increment: quantityDelta }
                }
            });
        },
        createPurchaseOrder: async (_, args, context) => {
            return prisma.purchaseOrder.create({
                data: {
                    tenantId: context?.tenantId || '00000000-0000-0000-0000-000000000001',
                    itemId: args.itemId,
                    quantity: args.quantity,
                    status: 'draft',
                    expectedDeliveryDate: args.expectedDeliveryDate,
                },
            });
        },
        recordChemicalApplication: async (_, args, context) => {
            const { jobId, technicianId, chemicalName, epaRegistrationNo, inventoryItemId, quantityUsed, unit, targetPests, weatherConditions, photoUrl, } = args;
            let matchedItem = null;
            if (inventoryItemId) {
                matchedItem = await prisma.inventoryItem.findUnique({
                    where: { id: inventoryItemId },
                });
            }
            else if (chemicalName) {
                matchedItem = await prisma.inventoryItem.findFirst({
                    where: {
                        name: { contains: chemicalName, mode: 'insensitive' },
                    },
                });
            }
            let inventoryUpdated = false;
            let lowStockWarning = false;
            let purchaseOrderDrafted = null;
            if (matchedItem) {
                const qtyToDeduct = Math.max(1, Math.round(Number(quantityUsed) || 1));
                const updatedItem = await prisma.inventoryItem.update({
                    where: { id: matchedItem.id },
                    data: {
                        quantity: {
                            decrement: qtyToDeduct,
                        },
                    },
                });
                inventoryUpdated = true;
                if (updatedItem.quantity <= updatedItem.minimumThreshold) {
                    lowStockWarning = true;
                    const reorderQty = Math.max(updatedItem.minimumThreshold * 2, 20);
                    const deliveryDate = new Date();
                    deliveryDate.setDate(deliveryDate.getDate() + 7);
                    purchaseOrderDrafted = await prisma.purchaseOrder.create({
                        data: {
                            tenantId: matchedItem.tenantId,
                            itemId: matchedItem.id,
                            quantity: reorderQty,
                            status: 'draft',
                            expectedDeliveryDate: deliveryDate,
                        },
                    });
                }
            }
            const log = await prisma.chemicalApplicationLog.create({
                data: {
                    jobId,
                    technicianId,
                    chemicalName,
                    epaRegistrationNo: epaRegistrationNo || null,
                    inventoryItemId: matchedItem ? matchedItem.id : (inventoryItemId || null),
                    quantityUsed: Number(quantityUsed),
                    unit,
                    targetPests: targetPests || null,
                    weatherConditions: weatherConditions || null,
                    photoUrl: photoUrl || null,
                },
                include: {
                    job: true,
                    technician: true,
                    inventoryItem: true,
                },
            });
            return {
                success: true,
                log,
                inventoryUpdated,
                lowStockWarning,
                purchaseOrderDrafted,
            };
        },
    },
    PurchaseOrder: {
        item: async (parent) => {
            if (parent.item)
                return parent.item;
            return prisma.inventoryItem.findUnique({ where: { id: parent.itemId } });
        }
    },
    ChemicalApplicationLog: {
        job: async (parent) => {
            if (parent.job)
                return parent.job;
            return prisma.job.findUnique({ where: { id: parent.jobId } });
        },
        technician: async (parent) => {
            if (parent.technician)
                return parent.technician;
            return prisma.technician.findUnique({ where: { id: parent.technicianId } });
        },
        inventoryItem: async (parent) => {
            if (!parent.inventoryItemId)
                return null;
            if (parent.inventoryItem)
                return parent.inventoryItem;
            return prisma.inventoryItem.findUnique({ where: { id: parent.inventoryItemId } });
        },
    },
};

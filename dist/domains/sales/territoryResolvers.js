"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.territoryResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.territoryResolvers = {
    Query: {
        territories: async (_, __, context) => {
            const tenantId = context?.tenantId || '00000000-0000-0000-0000-000000000000';
            const territories = await prisma.territory.findMany({
                where: { tenantId },
                include: {
                    assignedRep: true,
                    canvassPins: true,
                    doNotKnockRecords: true,
                },
                orderBy: { createdAt: 'desc' },
            });
            return territories.map((t) => {
                const totalPins = t.canvassPins.length;
                const pitched = t.canvassPins.filter((p) => p.status === 'PITCHED').length;
                const sold = t.canvassPins.filter((p) => p.status === 'SOLD').length;
                const notHome = t.canvassPins.filter((p) => p.status === 'NOT_HOME').length;
                const notInterested = t.canvassPins.filter((p) => p.status === 'NOT_INTERESTED').length;
                const dnkCount = t.canvassPins.filter((p) => p.isDoNotKnock).length + t.doNotKnockRecords.length;
                const conversionRate = pitched > 0 ? Math.round((sold / pitched) * 100) : 0;
                const penetrationRate = totalPins > 0 ? Math.round((sold / totalPins) * 100) : 0;
                return {
                    ...t,
                    quotaTarget: Number(t.quotaTarget || 0),
                    stats: {
                        totalPins,
                        pitched,
                        sold,
                        notHome,
                        notInterested,
                        dnkCount,
                        conversionRate,
                        penetrationRate,
                    },
                };
            });
        },
        territory: async (_, { id }) => {
            const territory = await prisma.territory.findUnique({
                where: { id },
                include: {
                    assignedRep: true,
                    canvassPins: true,
                    doNotKnockRecords: true,
                },
            });
            if (!territory)
                return null;
            return {
                ...territory,
                quotaTarget: Number(territory.quotaTarget || 0),
            };
        },
        territoryAnalytics: async (_, { id }) => {
            const territory = await prisma.territory.findUnique({
                where: { id },
                include: {
                    assignedRep: true,
                    canvassPins: true,
                    doNotKnockRecords: true,
                },
            });
            if (!territory) {
                throw new Error('Territory not found');
            }
            const totalKnocked = territory.canvassPins.length;
            const sold = territory.canvassPins.filter((p) => p.status === 'SOLD').length;
            const pitched = territory.canvassPins.filter((p) => p.status === 'PITCHED').length;
            const notHome = territory.canvassPins.filter((p) => p.status === 'NOT_HOME').length;
            const notInterested = territory.canvassPins.filter((p) => p.status === 'NOT_INTERESTED').length;
            const dnk = territory.doNotKnockRecords.length;
            const quota = Number(territory.quotaTarget) || 0;
            const quotaAttainment = quota > 0 ? Math.round((sold / quota) * 100) : 100;
            return {
                territoryId: territory.id,
                name: territory.name,
                assignedRep: territory.assignedRep,
                quotaTarget: quota,
                dealsClosed: sold,
                quotaAttainmentPercent: quotaAttainment,
                totalDoorsKnocked: totalKnocked,
                leadsPitched: pitched,
                notHomeCount: notHome,
                notInterestedCount: notInterested,
                doNotKnockCount: dnk,
                penetrationRate: totalKnocked > 0 ? Math.round((sold / totalKnocked) * 10000) / 100 : 0,
            };
        },
        doNotKnockRecords: async (_, __, context) => {
            const tenantId = context?.tenantId || '00000000-0000-0000-0000-000000000000';
            return prisma.doNotKnockRecord.findMany({
                where: { tenantId },
                include: { territory: true },
                orderBy: { createdAt: 'desc' },
            });
        },
    },
    Mutation: {
        createTerritory: async (_, args, context) => {
            const tenantId = context?.tenantId || '00000000-0000-0000-0000-000000000000';
            const created = await prisma.territory.create({
                data: {
                    tenantId,
                    name: args.name,
                    description: args.description || null,
                    assignedRepId: args.assignedRepId || null,
                    color: args.color || '#3b82f6',
                    polygonCoordinates: args.polygonCoordinates,
                    quotaTarget: args.quotaTarget || 0,
                    isActive: true,
                },
                include: {
                    assignedRep: true,
                    canvassPins: true,
                    doNotKnockRecords: true,
                },
            });
            return {
                ...created,
                quotaTarget: Number(created.quotaTarget || 0),
            };
        },
        updateTerritory: async (_, args) => {
            const { id, ...data } = args;
            const updated = await prisma.territory.update({
                where: { id },
                data,
                include: {
                    assignedRep: true,
                    canvassPins: true,
                    doNotKnockRecords: true,
                },
            });
            return {
                ...updated,
                quotaTarget: Number(updated.quotaTarget || 0),
            };
        },
        deleteTerritory: async (_, { id }) => {
            await prisma.territory.delete({ where: { id } });
            return true;
        },
        createDoNotKnock: async (_, args, context) => {
            const tenantId = context?.tenantId || '00000000-0000-0000-0000-000000000000';
            return prisma.doNotKnockRecord.create({
                data: {
                    tenantId,
                    address: args.address,
                    lat: args.lat || null,
                    lng: args.lng || null,
                    reason: args.reason || 'Customer Request',
                    territoryId: args.territoryId || null,
                    expiresAt: args.expiresAt || null,
                },
                include: { territory: true },
            });
        },
        deleteDoNotKnock: async (_, { id }) => {
            await prisma.doNotKnockRecord.delete({ where: { id } });
            return true;
        },
    },
    Territory: {
        assignedRep: async (parent) => {
            if (parent.assignedRep)
                return parent.assignedRep;
            if (!parent.assignedRepId)
                return null;
            return prisma.user.findUnique({ where: { id: parent.assignedRepId } });
        },
        canvassPins: async (parent) => {
            if (parent.canvassPins)
                return parent.canvassPins;
            return prisma.canvassPin.findMany({ where: { territoryId: parent.id } });
        },
        doNotKnockRecords: async (parent) => {
            if (parent.doNotKnockRecords)
                return parent.doNotKnockRecords;
            return prisma.doNotKnockRecord.findMany({ where: { territoryId: parent.id } });
        },
    },
    DoNotKnockRecord: {
        territory: async (parent) => {
            if (parent.territory)
                return parent.territory;
            if (!parent.territoryId)
                return null;
            return prisma.territory.findUnique({ where: { id: parent.territoryId } });
        },
    },
    CanvassPin: {
        territory: async (parent) => {
            if (parent.territory)
                return parent.territory;
            if (!parent.territoryId)
                return null;
            return prisma.territory.findUnique({ where: { id: parent.territoryId } });
        },
    },
};

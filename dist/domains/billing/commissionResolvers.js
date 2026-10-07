"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.commissionResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.commissionResolvers = {
    Query: {
        commissions: async (_, args) => {
            const where = args.salesRepId ? { salesRepId: args.salesRepId } : {};
            return prisma.commission.findMany({ where });
        },
    },
};

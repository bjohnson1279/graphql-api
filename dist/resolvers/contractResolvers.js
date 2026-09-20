"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.contractResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.contractResolvers = {
    Query: {
        serviceContracts: async (_, args) => {
            const where = args.customerId ? { customerId: args.customerId } : {};
            return prisma.serviceContract.findMany({ where });
        },
    },
};

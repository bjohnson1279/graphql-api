"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.agreementResolvers = void 0;
const client_1 = require("@prisma/client");
const AgreementService_1 = require("../services/AgreementService");
const prisma = new client_1.PrismaClient();
const agreementService = new AgreementService_1.AgreementService();
exports.agreementResolvers = {
    Query: {
        serviceAgreement: async (_, { id }) => {
            return prisma.serviceAgreement.findUnique({ where: { id } });
        }
    },
    Mutation: {
        generateAgreement: async (_, { tenantId, customerId, propertyId, cadence, recurringAmount, startDate }) => {
            return await agreementService.generateAgreement(tenantId, customerId, propertyId, cadence, recurringAmount, new Date(startDate));
        },
        signAgreement: async (_, { id, signatureSvg }) => {
            return await agreementService.signAgreement(id, signatureSvg);
        }
    }
};

import { PrismaClient } from '@prisma/client';
import { AgreementService } from '../services/AgreementService';
import path from 'path';
import fs from 'fs';

const prisma = new PrismaClient();
const agreementService = new AgreementService();

export const agreementResolvers = {
  Query: {
    serviceAgreement: async (_: any, { id }: { id: string }) => {
      return prisma.serviceAgreement.findUnique({ where: { id } });
    }
  },
  Mutation: {
    generateAgreement: async (_: any, { tenantId, customerId, propertyId, cadence, recurringAmount, startDate }: any) => {
      return await agreementService.generateAgreement(tenantId, customerId, propertyId, cadence, recurringAmount, new Date(startDate));
    },
    signAgreement: async (_: any, { id, signatureSvg }: { id: string, signatureSvg: string }) => {
      return await agreementService.signAgreement(id, signatureSvg);
    }
  }
};

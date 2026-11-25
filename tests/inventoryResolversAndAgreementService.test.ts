import fs from 'fs';

const mockPrisma: any = {
  inventoryItem: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  purchaseOrder: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
  chemicalApplicationLog: { findMany: jest.fn(), create: jest.fn() },
  serviceAgreement: { findUnique: jest.fn() },
};

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn().mockImplementation(() => mockPrisma),
}));

const mockGenExecute = jest.fn();
const mockSignExecute = jest.fn();
const mockRepoSave = jest.fn();

jest.mock('../src/infrastructure/sales/PrismaServiceAgreementRepository', () => ({
  PrismaServiceAgreementRepository: jest.fn().mockImplementation(() => ({
    save: (...args: any[]) => mockRepoSave(...args),
  })),
}));

jest.mock('../src/application/sales/GenerateAgreementUseCase', () => ({
  GenerateAgreementUseCase: jest.fn().mockImplementation(() => ({
    execute: (...args: any[]) => mockGenExecute(...args),
  })),
}));

jest.mock('../src/application/sales/SignAgreementUseCase', () => ({
  SignAgreementUseCase: jest.fn().mockImplementation(() => ({
    execute: (...args: any[]) => mockSignExecute(...args),
  })),
}));

jest.mock('pdfkit', () =>
  jest.fn().mockImplementation(() => ({
    pipe: jest.fn().mockReturnThis(),
    fontSize: jest.fn().mockReturnThis(),
    text: jest.fn().mockReturnThis(),
    end: jest.fn(),
  }))
);

import { inventoryResolvers } from '../src/domains/dispatch/inventoryResolvers';
import { AgreementService } from '../src/domains/sales/AgreementService';

describe('GraphQL API: inventoryResolvers and AgreementService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('inventoryResolvers', () => {
    it('covers Query.inventoryItems, inventoryItem, purchaseOrders, chemicalLogs, and epaReport', async () => {
      mockPrisma.inventoryItem.findMany.mockResolvedValueOnce([{ id: 'i1' }]);
      expect(await inventoryResolvers.Query.inventoryItems(null, {}, { tenantId: 't1' })).toEqual([{ id: 'i1' }]);

      mockPrisma.inventoryItem.findFirst.mockResolvedValueOnce({ id: 'i1' });
      expect(await inventoryResolvers.Query.inventoryItem(null, { id: 'i1' }, { tenantId: 't1' })).toEqual({ id: 'i1' });

      mockPrisma.purchaseOrder.findMany.mockResolvedValueOnce([{ id: 'po1' }]);
      expect(await inventoryResolvers.Query.purchaseOrders(null, {}, { tenantId: 't1' })).toEqual([{ id: 'po1' }]);

      mockPrisma.chemicalApplicationLog.findMany.mockResolvedValueOnce([{ id: 'log1' }]);
      expect(await inventoryResolvers.Query.chemicalLogs(null, { jobId: 'j1', technicianId: 'tech1' })).toEqual([{ id: 'log1' }]);

      mockPrisma.chemicalApplicationLog.findMany.mockResolvedValueOnce([
        { chemicalName: 'Termidor', epaRegistrationNo: 'EPA-1', quantityUsed: 2.5, unit: 'oz', targetPests: ['Termites', 'Ants'] },
        { chemicalName: 'Termidor', epaRegistrationNo: 'EPA-1', quantityUsed: 1.5, unit: 'oz', targetPests: 'Ants, Spiders' },
      ]);
      const report = await inventoryResolvers.Query.epaReport(null, {
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        chemicalName: 'Termidor',
      });
      expect(report.totalApplications).toBe(2);
      expect(report.summary[0].totalQuantity).toBe(4);
      expect(report.summary[0].targetPests).toEqual(['Termites', 'Ants', 'Spiders']);
    });

    it('covers Mutation.createInventoryItem, updateInventoryQuantity, createPurchaseOrder, and recordChemicalApplication', async () => {
      mockPrisma.inventoryItem.create.mockResolvedValueOnce({ id: 'i2' });
      expect(await inventoryResolvers.Mutation.createInventoryItem(null, { name: 'Spray', sku: 'S1', quantity: 5 }, { tenantId: 't1' })).toEqual({ id: 'i2' });

      mockPrisma.inventoryItem.update.mockResolvedValueOnce({ id: 'i2', quantity: 10 });
      expect(await inventoryResolvers.Mutation.updateInventoryQuantity(null, { id: 'i2', quantityDelta: 5 })).toEqual({ id: 'i2', quantity: 10 });

      mockPrisma.purchaseOrder.create.mockResolvedValueOnce({ id: 'po2' });
      expect(await inventoryResolvers.Mutation.createPurchaseOrder(null, { itemId: 'i2', quantity: 20 }, { tenantId: 't1' })).toEqual({ id: 'po2' });

      mockPrisma.chemicalApplicationLog.create.mockResolvedValueOnce({ id: 'log2', chemicalName: 'Spray' });
      mockPrisma.inventoryItem.findFirst.mockResolvedValueOnce({ id: 'i2', quantity: 2, minimumThreshold: 10 });
      mockPrisma.inventoryItem.update.mockResolvedValueOnce({ id: 'i2', quantity: 1, minimumThreshold: 10 });
      mockPrisma.purchaseOrder.findFirst.mockResolvedValueOnce(null);
      mockPrisma.purchaseOrder.create.mockResolvedValueOnce({ id: 'po-auto' });

      const rec = await inventoryResolvers.Mutation.recordChemicalApplication(
        null,
        { jobId: 'j1', technicianId: 'tech1', chemicalName: 'Spray', quantityUsed: 1, unit: 'oz' },
        { tenantId: 't1' }
      );
      expect(rec).toBeDefined();
      expect(mockPrisma.chemicalApplicationLog.create).toHaveBeenCalled();
    });
  });

  describe('AgreementService', () => {
    it('generates PDF, sets pdfUrl, saves via repo, and signs agreement', async () => {
      const setPdfUrl = jest.fn();
      mockGenExecute.mockResolvedValueOnce({ id: 'agr-1', setPdfUrl });
      mockPrisma.serviceAgreement.findUnique.mockResolvedValueOnce({ id: 'agr-1', pdfUrl: '/uploads/agreements/agr-1.pdf' });

      jest.spyOn(fs, 'existsSync').mockReturnValueOnce(false);
      jest.spyOn(fs, 'mkdirSync').mockImplementationOnce(() => undefined as any);
      jest.spyOn(fs, 'createWriteStream').mockReturnValueOnce({} as any);

      const svc = new AgreementService();
      const created = await svc.generateAgreement('t1', 'c1', 'p1', 'MONTHLY', 99, new Date('2026-06-01'));
      expect(setPdfUrl).toHaveBeenCalledWith('/uploads/agreements/agr-1.pdf');
      expect(mockRepoSave).toHaveBeenCalled();
      expect(created?.id).toBe('agr-1');

      mockSignExecute.mockResolvedValueOnce({ agreement: { id: 'agr-1' } });
      mockPrisma.serviceAgreement.findUnique.mockResolvedValueOnce({ id: 'agr-1', status: 'SIGNED' });
      const signed = await svc.signAgreement('agr-1', '<svg/>');
      expect(signed?.status).toBe('SIGNED');
    });
  });
});

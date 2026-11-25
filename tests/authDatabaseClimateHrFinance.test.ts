import { EventEmitter } from 'events';
import https from 'https';
import express from 'express';

const mockPrisma: any = {
  user: { findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
  trainingCourse: { findMany: jest.fn(), findFirst: jest.fn() },
  employeeCertification: { create: jest.fn() },
  serviceContract: { findMany: jest.fn() },
  commission: { findMany: jest.fn() },
  invoice: { findMany: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn().mockImplementation((opts?: any) => ({
    ...mockPrisma,
    __opts: opts,
    $queryRaw: jest.fn().mockResolvedValue([{ name: 'servicing_crm_runtime', rolsuper: false, rolbypassrls: false }]),
    $transaction: jest.fn(async (arg: any) => (typeof arg === 'function' ? arg({ $queryRaw: jest.fn().mockResolvedValue([]) }) : Promise.all(arg))),
    $extends: jest.fn((ext: any) => ({ __ext: ext, customMethod: jest.fn(() => 'bound') })),
  })),
}));

const mockAuthenticate = jest.fn();
jest.mock('../src/shared/auth/session', () => ({
  authenticate: (...args: any[]) => mockAuthenticate(...args),
  staffRoles: ['SUPER_ADMIN', 'MANAGER', 'DISPATCHER', 'TECHNICIAN', 'CSR'],
}));

const mockVerifyPassword = jest.fn();
const mockHashPassword = jest.fn().mockResolvedValue('pbkdf2_sha256:600000:salt:hash');
jest.mock('../src/shared/auth/password', () => ({
  verifyPassword: (...args: any[]) => mockVerifyPassword(...args),
  hashPassword: (...args: any[]) => mockHashPassword(...args),
}));

import authRoutes from '../src/shared/auth/authRoutes';
import { ClimateService } from '../src/domains/analytics/ClimateService';
import { getStaff, getCourses, assignCertification } from '../src/domains/hr/hrController';
import { getFinancialReport } from '../src/domains/billing/financeController';

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined,
    status(c: number) { this.statusCode = c; return this; },
    set(k: string, v: string) { this.headers[k] = v; return this; },
    json(b: any) { this.body = b; return this; },
  };
  return res;
}

describe('GraphQL API: authRoutes, database, ClimateService, hrController, and financeController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('shared/auth/authRoutes.ts', () => {
    const loginLayer = (authRoutes as any).stack.find((l: any) => l.route?.path === '/login');
    const loginHandler = loginLayer.route.stack[loginLayer.route.stack.length - 1].handle;
    const meLayer = (authRoutes as any).stack.find((l: any) => l.route?.path === '/me');
    const meHandler = meLayer.route.stack[meLayer.route.stack.length - 1].handle;

    it('handles POST /login validation, missing secret, invalid credentials, scrypt upgrade, and DB errors', async () => {
      const origSecret = process.env.JWT_SECRET;
      delete process.env.JWT_SECRET;
      const r503 = mockRes();
      await loginHandler({ body: {} }, r503);
      expect(r503.statusCode).toBe(503);

      process.env.JWT_SECRET = 'test-secret';
      const r400 = mockRes();
      await loginHandler({ body: { email: 123 } }, r400);
      expect(r400.statusCode).toBe(400);

      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      mockVerifyPassword.mockResolvedValueOnce(false);
      const r401 = mockRes();
      await loginHandler({ body: { email: 'a@b.com', password: 'pw' } }, r401);
      expect(r401.statusCode).toBe(401);

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'u1', tenantId: 't1', role: 'MANAGER', email: 'mgr@test.com', passwordHash: 'scrypt:salt:hash',
      });
      mockVerifyPassword.mockResolvedValueOnce(true);
      mockPrisma.user.update.mockResolvedValueOnce({});
      const r200 = mockRes();
      await loginHandler({ body: { email: 'MGR@TEST.COM', password: 'secret' } }, r200);
      expect(r200.statusCode).toBe(200);
      expect(r200.body.token).toContain('.');
      expect(mockPrisma.user.update).toHaveBeenCalled();

      mockPrisma.user.findUnique.mockRejectedValueOnce(new Error('DB offline'));
      const rErr = mockRes();
      await loginHandler({ body: { email: 'mgr@test.com', password: 'secret' } }, rErr);
      expect(rErr.statusCode).toBe(503);
      process.env.JWT_SECRET = origSecret;
    });

    it('handles GET /me for staff, non-staff 403, and auth failure', async () => {
      mockAuthenticate.mockResolvedValueOnce({ id: 'u1', role: 'MANAGER' });
      const r200 = mockRes();
      await meHandler({ headers: { authorization: 'Bearer ok' } }, r200);
      expect(r200.statusCode).toBe(200);

      mockAuthenticate.mockResolvedValueOnce({ id: 'c1', role: 'CUSTOMER' });
      const r403 = mockRes();
      await meHandler({ headers: { authorization: 'Bearer cust' } }, r403);
      expect(r403.statusCode).toBe(403);

      mockAuthenticate.mockRejectedValueOnce(Object.assign(new Error('Expired'), { status: 401 }));
      const r401 = mockRes();
      await meHandler({ headers: {} }, r401);
      expect(r401.statusCode).toBe(401);
    });
  });

  describe('shared/database.ts', () => {
    const origEnv = { ...process.env };
    afterEach(() => {
      process.env = { ...origEnv };
      jest.resetModules();
    });

    it('covers RLS extension, worker context, transactions, and role verification', async () => {
      jest.resetModules();
      process.env.NODE_ENV = 'production';
      process.env.DATABASE_URL = 'postgres://runtime';
      process.env.AUTH_DATABASE_URL = 'postgres://auth';
      process.env.WORKER_DATABASE_URL = 'postgres://worker';

      const dbMod = require('../src/shared/database');
      const client: any = new dbMod.PrismaClient();
      expect(client.customMethod()).toBe('bound');
      expect(() => client.$transaction([])).toThrow('Use an interactive transaction');
      expect(await dbMod.databaseContext.run({ jwt: 'j1' }, () => client.$transaction(async () => 'ok'))).toBe('ok');
      expect(await dbMod.inWorkerContext(() => client.$transaction(async () => 'w-ok'))).toBe('w-ok');

      const allOps = client.__ext.query.$allOperations;
      expect(await dbMod.databaseContext.run({ jwt: 'j1' }, () => allOps({ model: 'Job', operation: 'findMany', args: {}, query: jest.fn().mockResolvedValue([1]) }))).toEqual([1]);
      await dbMod.inWorkerContext(() => allOps({ model: 'User', operation: 'findFirst', args: {}, query: jest.fn() }));

      process.env.DATABASE_ISOLATION_REQUIRED = 'true';
      await expect(dbMod.verifyDatabaseRoles()).rejects.toThrow('Unsafe database role configuration');
    });
  });

  describe('ClimateService', () => {
    it('covers WMO descriptions, pest impact rules, fallbacks, and Open-Meteo responses', async () => {
      for (const code of [0, 1, 2, 3, 45, 51, 61, 71, 80, 95, 999]) {
        expect(ClimateService.getWeatherDescription(code)).toBeTruthy();
      }
      expect(ClimateService.evaluatePestImpact(90, 75, 0.5, 20)).toContain('Excessive heat');
      expect(ClimateService.evaluatePestImpact(40, 25, 0, 2)).toContain('Low ambient temperature');
      expect(ClimateService.evaluatePestImpact(72, 50, 0, 5)).toContain('Optimal temperature range');

      const getSpy = jest.spyOn(https, 'get');
      getSpy.mockImplementationOnce((_u: any, _o: any, cb: any) => {
        const res = new EventEmitter() as any;
        res.statusCode = 200;
        cb(res);
        res.emit('data', JSON.stringify({ current: { temperature_2m: 75, relative_humidity_2m: 50, precipitation: 0, wind_speed_10m: 5, weather_code: 0 } }));
        res.emit('end');
        return new EventEmitter() as any;
      });
      const live = await ClimateService.getClimateData(39.7, -104.9);
      expect(live.source).toBe('open-meteo');
      expect((await ClimateService.getClimateData(39.7, -104.9)).cached).toBe(true);
    });
  });

  describe('hrController & financeController', () => {
    it('covers getStaff, getCourses, and assignCertification success/404/500 paths', async () => {
      mockPrisma.user.findMany.mockResolvedValueOnce([{ id: 'u1', email: 'a@b.com', passwordHash: 'secret' }]);
      const r1 = mockRes();
      await getStaff({ user: { tenantId: 't1' } } as any, r1);
      expect(r1.body).toEqual([{ id: 'u1', email: 'a@b.com' }]);

      mockPrisma.user.findMany.mockRejectedValueOnce(new Error('fail'));
      const r1e = mockRes();
      await getStaff({ user: { tenantId: 't1' } } as any, r1e);
      expect(r1e.statusCode).toBe(500);

      mockPrisma.trainingCourse.findMany.mockResolvedValueOnce([{ id: 'c1' }]);
      const r2 = mockRes();
      await getCourses({ user: { tenantId: 't1' } } as any, r2);
      expect(r2.body).toEqual([{ id: 'c1' }]);

      mockPrisma.user.findFirst.mockResolvedValueOnce(null);
      mockPrisma.trainingCourse.findFirst.mockResolvedValueOnce(null);
      const r3 = mockRes();
      await assignCertification({ user: { tenantId: 't1' }, body: { userId: 'u1', courseId: 'c1' } } as any, r3);
      expect(r3.statusCode).toBe(404);

      mockPrisma.user.findFirst.mockResolvedValueOnce({ id: 'u1' });
      mockPrisma.trainingCourse.findFirst.mockResolvedValueOnce({ id: 'c1' });
      mockPrisma.employeeCertification.create.mockResolvedValueOnce({ id: 'cert-1' });
      const r4 = mockRes();
      await assignCertification({ user: { tenantId: 't1' }, body: { userId: 'u1', courseId: 'c1', expiresAt: '2027-01-01' } } as any, r4);
      expect(r4.statusCode).toBe(201);
    });

    it('covers getFinancialReport across all 5 cadences, empty fallback, real invoices, and 500 error', async () => {
      mockPrisma.serviceContract.findMany.mockResolvedValueOnce([
        { cadence: 'MONTHLY', recurringAmount: 100 },
        { cadence: 'QUARTERLY', recurringAmount: 300 },
        { cadence: 'SEMI_ANNUALLY', recurringAmount: 600 },
        { cadence: 'ANNUALLY', recurringAmount: 1200 },
        { cadence: 'BI_MONTHLY', recurringAmount: 200 },
      ]);
      mockPrisma.commission.findMany.mockResolvedValueOnce([{ amount: 50 }, { amount: 25 }]);
      mockPrisma.invoice.findMany.mockResolvedValueOnce([]);
      const r1 = mockRes();
      await getFinancialReport({} as any, r1);
      expect(r1.body.mrr).toBe(500);
      expect(r1.body.arr).toBe(6000);
      expect(r1.body.totalCommissions).toBe(75);
      expect(r1.body.outstandingInvoices).toHaveLength(2);

      mockPrisma.serviceContract.findMany.mockRejectedValueOnce(new Error('DB error'));
      const r2 = mockRes();
      await getFinancialReport({} as any, r2);
      expect(r2.statusCode).toBe(500);
    });
  });
});

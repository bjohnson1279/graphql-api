jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => ({})),
}));

jest.mock('ioredis', () =>
  jest.fn().mockImplementation(() => ({
    call: jest.fn().mockResolvedValue('OK'),
  }))
);

jest.mock('rate-limit-redis', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    init: jest.fn(),
    increment: jest.fn().mockResolvedValue({ totalHits: 1, resetTime: new Date() }),
    decrement: jest.fn(),
    resetKey: jest.fn(),
  })),
}));

import { resolvers } from '../src/resolvers/index';
import { apiLimiter } from '../src/shared/middleware/rateLimiter';
import twilioRoutes from '../src/domains/comms/twilioRoutes';
import contractRoutes from '../src/domains/crm/contractRoutes';
import customerRoutes from '../src/domains/crm/customerRoutes';
import financeRoutes from '../src/domains/billing/financeRoutes';
import routingRoutes from '../src/domains/dispatch/routingRoutes';
import technicianRoutes from '../src/domains/dispatch/technicianRoutes';
import hrRoutes from '../src/domains/hr/hrRoutes';
import agreementRoutes from '../src/domains/sales/agreementRoutes';
import canvassRoutes from '../src/domains/sales/canvassRoutes';

describe('GraphQL Root Resolvers RBAC, RateLimiter, and Remaining Express Routers', () => {
  it('enforces UNAUTHENTICATED and FORBIDDEN RBAC guards on merged root resolvers', () => {
    expect(typeof resolvers.Query.jobs).toBe('function');
    expect(typeof resolvers.Query.financialReport).toBe('function');
    expect(typeof resolvers.Mutation.createJob).toBe('function');

    // Missing actor -> UNAUTHENTICATED
    expect(() => (resolvers.Query as any).financialReport(null, {}, {}, {})).toThrow('Sign in is required');

    // Non-manager calling manager-only resolver -> FORBIDDEN
    expect(() =>
      (resolvers.Query as any).financialReport(null, {}, { actor: { id: 'u-1', tenantId: 't-1', role: 'TECHNICIAN' } }, {})
    ).toThrow('Insufficient permissions');

    // Non-staff calling staff-only resolver -> FORBIDDEN
    expect(() =>
      (resolvers.Query as any).customers(null, {}, { actor: { id: 'u-2', tenantId: 't-1', role: 'CUSTOMER' } }, {})
    ).toThrow('Insufficient permissions');
  });

  it('initializes apiLimiter and all remaining domain Express routers', () => {
    expect(apiLimiter).toBeDefined();
    for (const router of [
      twilioRoutes,
      contractRoutes,
      customerRoutes,
      financeRoutes,
      routingRoutes,
      technicianRoutes,
      hrRoutes,
      agreementRoutes,
      canvassRoutes,
    ]) {
      expect(router).toBeDefined();
      expect(Array.isArray((router as any).stack)).toBe(true);
      expect((router as any).stack.length).toBeGreaterThan(0);
    }
  });
});

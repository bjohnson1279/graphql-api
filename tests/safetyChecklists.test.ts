// Feature #27: OSHA/EPA safety checklists. Policy lives in PostgreSQL safety_api; these
// tests cover the REST routes, the GraphQL resolvers and schema, and error mapping.
const mockPrisma: any = { $queryRaw: jest.fn() };
jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
  authenticationClient: jest.fn(() => mockPrisma),
}));
const mockActor: jest.Mock = jest.fn(() => ({ id: 'u-1', tenantId: 't-1', role: 'TECHNICIAN' }));
jest.mock('../src/domains/crm/callbackService', () => {
  const actual = jest.requireActual('../src/domains/crm/callbackService');
  return { ...actual, callbackActor: (...args: any[]) => mockActor(...args) };
});

import express from 'express';
import http from 'http';
import { AddressInfo } from 'net';
import { buildSchema } from 'graphql';
import safetyRoutes from '../src/domains/crm/safetyRoutes';
import { safetyResolvers } from '../src/domains/crm/safetyResolvers';
import { safetyCommand } from '../src/domains/crm/safetyService';
import { CallbackError } from '../src/domains/crm/callbackService';
import { requiredRoles } from '../src/shared/auth/session';
import { typeDefs } from '../src/typeDefs';

const lastCall = () => {
  const [strings, ...values] = mockPrisma.$queryRaw.mock.calls.at(-1);
  return { sql: strings.join('?'), action: values[0], tenant: values[1], actor: values[2], body: JSON.parse(values[3]) };
};

describe('safety REST routes (GraphQL server)', () => {
  let server: http.Server;
  let base: string;
  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: '3000kb' }));
    app.use('/api/v1/safety', safetyRoutes);
    server = http.createServer(app);
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/safety`;
  });
  afterAll(() => new Promise(r => server.close(r)));
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['GET', '/checklists?include_inactive=true', 'checklists', { include_inactive: 'true' }],
    ['POST', '/checklists', 'save_checklist', {}],
    ['POST', '/checklists/c-1', 'save_checklist', { id: 'c-1' }],
    ['GET', '/jobs/j-1/requirements?product_ids=p-1', 'requirements', { job_id: 'j-1', product_ids: 'p-1' }],
    ['POST', '/jobs/j-1/logs', 'submit', { job_id: 'j-1' }],
    ['GET', '/logs', 'logs', {}],
    ['GET', '/logs/l-1', 'log', { id: 'l-1' }],
    ['GET', '/summary', 'summary', {}],
  ])('%s %s -> safety_api(%s)', async (method, path, action, expected) => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([{ result: { ok: true } }]);
    const res = await fetch(base + path, {
      method,
      headers: { authorization: 'Bearer tok', 'content-type': 'application/json' },
      body: method === 'POST' ? JSON.stringify({ tenant_id: 'forged', id: 'c-1' }) : undefined,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const call = lastCall();
    expect(call.sql).toContain('safety_api(');
    expect([call.action, call.tenant, call.actor]).toEqual([action, 't-1', 'u-1']);
    expect(call.body).toMatchObject(expected);
  });

  it('accepts a 1.5 MB PPE photo and maps policy errors', async () => {
    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: 'P0400', message: 'ERROR: A PPE photo is required for this job' } });
    const res = await fetch(base + '/jobs/j-1/logs', {
      method: 'POST',
      headers: { authorization: 'Bearer tok', 'content-type': 'application/json' },
      body: JSON.stringify({ ppe_photo_data_url: 'data:image/png;base64,' + 'A'.repeat(1_500_000) }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'A PPE photo is required for this job' });
  });

  it('hides unexpected failures', async () => {
    mockActor.mockImplementationOnce(() => {
      throw new Error('secret');
    });
    const res = await fetch(base + '/summary');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Safety request failed' });
  });

  it('leaves authorization to PostgreSQL', () => {
    expect(requiredRoles('/api/v1/safety/logs')).toBeNull();
  });
});

describe('safety GraphQL resolvers', () => {
  const ctx = { authorization: 'Bearer tok' };
  beforeEach(() => jest.clearAllMocks());

  it('maps each field to a safety_api action', async () => {
    for (const [fn, args, action] of [
      [() => safetyResolvers.Query.safetyChecklists(null, {}, ctx), {}, 'checklists'],
      [() => safetyResolvers.Query.safetyRequirements(null, { job_id: 'j-1', product_ids: ['p-1'] }, ctx), { job_id: 'j-1', product_ids: ['p-1'] }, 'requirements'],
      [() => safetyResolvers.Query.safetyLogs(null, { limit: 5 }, ctx), { limit: 5 }, 'logs'],
      [() => safetyResolvers.Query.safetyLog(null, { id: 'l-1' }, ctx), { id: 'l-1' }, 'log'],
      [() => safetyResolvers.Query.safetySummary(null, {}, ctx), {}, 'summary'],
      [() => safetyResolvers.Mutation.saveSafetyChecklist(null, { input: { name: 'PPE' } }, ctx), { name: 'PPE' }, 'save_checklist'],
      [() => safetyResolvers.Mutation.saveSafetyChecklist(null, { input: undefined as any }, ctx), {}, 'save_checklist'],
      [() => safetyResolvers.Mutation.submitSafetyLog(null, { job_id: 'j-1', input: { job_id: 'forged', notes: 'n' } }, ctx), { job_id: 'j-1', notes: 'n' }, 'submit'],
      [() => safetyResolvers.Mutation.submitSafetyLog(null, { job_id: 'j-1', input: undefined as any }, ctx), { job_id: 'j-1' }, 'submit'],
    ] as const) {
      mockPrisma.$queryRaw.mockResolvedValueOnce([{ result: { ok: action } }]);
      expect(await (fn as () => Promise<unknown>)()).toEqual({ ok: action });
      expect(lastCall().action).toBe(action);
      expect(lastCall().body).toEqual(args);
    }
  });

  it.each([
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [409, 'SAFETY_ERROR'],
  ])('maps status %i to %s', async (status, code) => {
    mockActor.mockImplementationOnce(() => {
      throw new CallbackError(status, 'denied');
    });
    await expect(safetyResolvers.Query.safetySummary(null, {}, ctx)).rejects.toMatchObject({ extensions: { status, code } });
  });

  it('wraps unknown errors as 500', async () => {
    mockActor.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await expect(safetyResolvers.Query.safetyLog(null, { id: 'x' }, ctx)).rejects.toMatchObject({ message: 'Safety request failed', extensions: { status: 500 } });
  });

  it('declares the fields in the schema', () => {
    const schema = buildSchema(typeDefs);
    for (const f of ['safetyChecklists', 'safetyRequirements', 'safetyLogs', 'safetyLog', 'safetySummary']) expect(schema.getQueryType()!.getFields()[f]).toBeDefined();
    for (const f of ['saveSafetyChecklist', 'submitSafetyLog']) expect(schema.getMutationType()!.getFields()[f]).toBeDefined();
  });
});

describe('safetyCommand', () => {
  it.each([
    ['P0403', 403],
    ['P0404', 404],
    ['P0409', 409],
    ['P0503', 503],
    ['22P02', 400],
    ['23505', 409],
  ])('%s -> %i', async (code, status) => {
    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code } });
    await expect(safetyCommand({ id: 'u', tenantId: 't', role: 'MANAGER' } as any, 'logs')).rejects.toMatchObject({ status });
  });
  it('hides internal errors', async () => {
    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('secret'));
    await expect(safetyCommand({ id: 'u', tenantId: 't', role: 'MANAGER' } as any, 'logs')).rejects.toMatchObject({ status: 500, message: 'Safety request failed' });
  });
});

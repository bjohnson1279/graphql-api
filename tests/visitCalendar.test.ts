// Feature #24: projected recurring visits and visit reminder settings. Policy lives in
// PostgreSQL visit_calendar_api; these tests cover the REST routes, the GraphQL resolvers
// and schema, and error mapping.
const mockPrisma: any = { $queryRaw: jest.fn() };
jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
  authenticationClient: jest.fn(() => mockPrisma),
}));
const mockActor: jest.Mock = jest.fn(() => ({ id: 'u-1', tenantId: 't-1', role: 'MANAGER' }));
jest.mock('../src/domains/crm/callbackService', () => {
  const actual = jest.requireActual('../src/domains/crm/callbackService');
  return { ...actual, callbackActor: (...args: any[]) => mockActor(...args) };
});

import express from 'express';
import http from 'http';
import { AddressInfo } from 'net';
import { buildSchema } from 'graphql';
import visitCalendarRoutes from '../src/domains/crm/visitCalendarRoutes';
import { visitCalendarResolvers } from '../src/domains/crm/visitCalendarResolvers';
import { visitCalendarCommand } from '../src/domains/crm/visitCalendarService';
import { CallbackError } from '../src/domains/crm/callbackService';
import { requiredRoles } from '../src/shared/auth/session';
import { typeDefs } from '../src/typeDefs';

const lastCall = () => {
  const [strings, ...values] = mockPrisma.$queryRaw.mock.calls.at(-1);
  return { sql: strings.join('?'), action: values[0], tenant: values[1], actor: values[2], body: JSON.parse(values[3]) };
};

describe('visit calendar REST routes (GraphQL server)', () => {
  let server: http.Server;
  let base: string;
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/v1/visit-calendar', visitCalendarRoutes);
    server = http.createServer(app);
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/visit-calendar`;
  });
  afterAll(() => new Promise(r => server.close(r)));
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['GET', '/projected?from=2026-12-01&through=2027-01-01', 'projected', { from: '2026-12-01', through: '2027-01-01' }],
    ['GET', '/settings', 'settings', {}],
    ['PUT', '/settings', 'save_settings', { completed_notice: true }],
  ])('%s %s -> visit_calendar_api(%s)', async (method, path, action, expected) => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([{ result: { ok: true } }]);
    const res = await fetch(base + path, {
      method,
      headers: { authorization: 'Bearer tok', 'content-type': 'application/json' },
      body: method === 'PUT' ? JSON.stringify({ completed_notice: true }) : undefined,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const call = lastCall();
    expect(call.sql).toContain('visit_calendar_api(');
    expect([call.action, call.tenant, call.actor]).toEqual([action, 't-1', 'u-1']);
    expect(call.body).toEqual(expected);
  });

  it('maps policy errors', async () => {
    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: 'P0400', message: 'ERROR: Choose a valid date range of at most 62 days' } });
    const res = await fetch(base + '/projected?from=x&through=y');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Choose a valid date range of at most 62 days' });
  });

  it('hides unexpected failures', async () => {
    mockActor.mockImplementationOnce(() => {
      throw new Error('secret');
    });
    const res = await fetch(base + '/settings');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Visit calendar request failed' });
  });

  it('leaves authorization to PostgreSQL', () => {
    expect(requiredRoles('/api/v1/visit-calendar/projected')).toBeNull();
  });
});

describe('visit calendar GraphQL resolvers', () => {
  const ctx = { authorization: 'Bearer tok' };
  beforeEach(() => jest.clearAllMocks());

  it('maps each field to a visit_calendar_api action', async () => {
    for (const [fn, args, action] of [
      [() => visitCalendarResolvers.Query.projectedVisits(null, { from: 'a', through: 'b' }, ctx), { from: 'a', through: 'b' }, 'projected'],
      [() => visitCalendarResolvers.Query.visitReminderSettings(null, {}, ctx), {}, 'settings'],
      [() => visitCalendarResolvers.Mutation.saveVisitReminderSettings(null, { input: { reminder_48h: false } }, ctx), { reminder_48h: false }, 'save_settings'],
      [() => visitCalendarResolvers.Mutation.saveVisitReminderSettings(null, { input: undefined as any }, ctx), {}, 'save_settings'],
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
    [400, 'VISIT_CALENDAR_ERROR'],
  ])('maps status %i to %s', async (status, code) => {
    mockActor.mockImplementationOnce(() => {
      throw new CallbackError(status, 'denied');
    });
    await expect(visitCalendarResolvers.Query.visitReminderSettings(null, {}, ctx)).rejects.toMatchObject({ extensions: { status, code } });
  });

  it('wraps unknown errors as 500', async () => {
    mockActor.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await expect(visitCalendarResolvers.Query.projectedVisits(null, {}, ctx)).rejects.toMatchObject({ message: 'Visit calendar request failed', extensions: { status: 500 } });
  });

  it('declares the fields in the schema', () => {
    const schema = buildSchema(typeDefs);
    for (const f of ['projectedVisits', 'visitReminderSettings']) expect(schema.getQueryType()!.getFields()[f]).toBeDefined();
    expect(schema.getMutationType()!.getFields().saveVisitReminderSettings).toBeDefined();
  });
});

describe('visitCalendarCommand', () => {
  it.each([
    ['P0401', 401],
    ['P0403', 403],
    ['P0404', 404],
    ['P0409', 409],
    ['22P02', 400],
    ['22008', 400],
  ])('%s -> %i', async (code, status) => {
    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code } });
    await expect(visitCalendarCommand({ id: 'u', tenantId: 't', role: 'MANAGER' } as any, 'settings')).rejects.toMatchObject({ status });
  });
  it('defaults the body and hides internal errors', async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([{ result: [] }]);
    expect(await visitCalendarCommand({ id: 'u', tenantId: 't', role: 'MANAGER' } as any, 'projected')).toEqual([]);
    expect(lastCall().body).toEqual({});
    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('secret'));
    await expect(visitCalendarCommand({ id: 'u', tenantId: 't', role: 'MANAGER' } as any, 'settings')).rejects.toMatchObject({ status: 500, message: 'Visit calendar request failed' });
  });
});

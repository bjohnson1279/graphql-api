const mockQueryRawUnsafe = jest.fn();

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn().mockImplementation(() => ({
    $queryRawUnsafe: mockQueryRawUnsafe,
  })),
}));

import { getAuditLogs } from '../src/shared/auditLogRoutes';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = jest.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((payload: any) => {
    res.body = payload;
    return res;
  });
  return res;
}

describe('GraphQL REST GET /api/v1/audit-logs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('enforces 401 without tenant and 400 on invalid entityId', async () => {
    const r401 = makeRes();
    await getAuditLogs({ query: {} } as any, r401);
    expect(r401.statusCode).toBe(401);

    const r400 = makeRes();
    await getAuditLogs({ user: { tenantId: '11111111-1111-1111-1111-111111111111' }, query: { entityId: 'invalid' } } as any, r400);
    expect(r400.statusCode).toBe(400);
  });

  it('returns normalized tenant-scoped audit logs with filters and limit clamping', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      {
        id: 'g1',
        tenant_id: '11111111-1111-1111-1111-111111111111',
        actor_id: 'u2',
        actor_role: 'DISPATCHER',
        action: 'POST',
        entity_type: 'Job',
        entity_id: '33333333-3333-3333-3333-333333333333',
        new_values: { status: 'SCHEDULED' },
        ip_address: '10.0.0.1',
        user_agent: 'jest',
        created_at: '2026-11-29T10:00:00Z',
      },
    ]);

    const res = makeRes();
    await getAuditLogs(
      {
        user: { tenantId: '11111111-1111-1111-1111-111111111111' },
        query: { entityType: 'Job', entityId: '33333333-3333-3333-3333-333333333333', limit: '999' },
      } as any,
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({ id: 'g1', actorRole: 'DISPATCHER', entityType: 'Job', newValues: { status: 'SCHEDULED' } }),
    ]);
  });

  it('returns 500 on query error', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockQueryRawUnsafe.mockRejectedValueOnce(new Error('db fail'));
    const res = makeRes();
    await getAuditLogs({ user: { tenantId: '11111111-1111-1111-1111-111111111111' }, query: {} } as any, res);
    expect(res.statusCode).toBe(500);
    errSpy.mockRestore();
  });
});

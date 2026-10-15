import { EventEmitter } from 'events';
import { PrismaClient } from '@prisma/client';
import { auditMiddleware } from '../src/shared/middleware/auditMiddleware';
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => ({ $executeRawUnsafe: jest.fn().mockResolvedValue(1) }))
}));
const sql = (PrismaClient as unknown as jest.Mock).mock.results[0].value.$executeRawUnsafe;
beforeEach(() => sql.mockClear());

test('requests without an actor never create a fabricated tenant audit row', async () => {
  const response = new EventEmitter();
  const next = jest.fn();
  await auditMiddleware({ method: 'POST', path: '/graphql' } as any, response as any, next);
  response.emit('finish');
  expect(next).toHaveBeenCalledTimes(1);
  expect(response.listenerCount('finish')).toBe(0);
  expect(sql).not.toHaveBeenCalled();
});
test('identified writes retain the supplied tenant and actor', async () => {
  const response = new EventEmitter();
  const user = { tenantId: '00000000-0000-4000-8000-000000000001',
    id: '00000000-0000-4000-8000-000000000002', role: 'MANAGER' };
  await auditMiddleware({ method: 'POST', path: '/api/v1/jobs',
    user, body: {}, ip: '192.0.2.1', get: () => undefined } as any, response as any, jest.fn());
  response.emit('finish');
  await new Promise(resolve => setImmediate(resolve));
  expect(sql).toHaveBeenCalledTimes(1);
  expect(sql.mock.calls[0].slice(1,4)).toEqual([user.tenantId, user.id, user.role]);
});

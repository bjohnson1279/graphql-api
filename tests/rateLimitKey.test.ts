import { rateLimitKey } from '../src/shared/middleware/rateLimitKey';

test('IPv6 addresses within the same /56 subnet share a quota', () => {
  expect(rateLimitKey({ ip: '2001:db8:1234:5600::1' }))
    .toBe(rateLimitKey({ ip: '2001:db8:1234:56ff::2' }));
  expect(rateLimitKey({ ip: '2001:db8:1234:5600::1' }))
    .not.toBe(rateLimitKey({ ip: '2001:db8:5678::1' }));
});
test('IPv4 clients retain separate quotas', () => {
  expect(rateLimitKey({ ip: '192.0.2.1' })).not.toBe(rateLimitKey({ ip: '192.0.2.2' }));
});
test('user quotas remain scoped by tenant and identity', () => {
  expect(rateLimitKey({ user: { tenantId: 'a', id: 'one' } })).toBe('a:one');
  expect(rateLimitKey({ user: { tenantId: 'a', id: 'one' } }))
    .not.toBe(rateLimitKey({ user: { tenantId: 'b', id: 'one' } }));
  expect(rateLimitKey({ user: { tenantId: 'a', id: 'one' } }))
    .not.toBe(rateLimitKey({ user: { tenantId: 'a', id: 'two' } }));
});

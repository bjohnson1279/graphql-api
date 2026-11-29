let capturedStorageOpts: any = null;

jest.mock('multer', () => {
  const fn: any = () => ({
    single: () => (_req: any, _res: any, next: any) => next(),
  });
  fn.diskStorage = (opts: any) => {
    capturedStorageOpts = opts;
    return opts;
  };
  return fn;
});

jest.mock('../src/shared/database', () => ({
  authenticationClient: jest.fn(() => ({})),
  PrismaClient: jest.fn().mockImplementation(() => ({
    propertyPhoto: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    serviceContract: { findMany: jest.fn().mockResolvedValue([]) },
  })),
}));

import fs from 'fs';
import '../src/domains/dispatch/propertyRoutes';
import { resolvers } from '../src/resolvers/index';

describe('GraphQL API final 99.8%+ line closure', () => {
  it('exercises multer diskStorage destination and filename callbacks in propertyRoutes.ts', () => {
    expect(capturedStorageOpts).not.toBeNull();
    const mkdirSpy = jest.spyOn(fs, 'mkdir').mockImplementation(((_p: any, _o: any, cb?: any) => {
      if (typeof _o === 'function') _o(null);
      else cb?.(null);
    }) as any);

    const destCb = jest.fn();
    capturedStorageOpts.destination({}, { originalname: 'photo.jpg' }, destCb);
    expect(destCb).toHaveBeenCalledWith(null, expect.stringContaining('uploads'));

    const nameCb = jest.fn();
    capturedStorageOpts.filename({}, { originalname: 'backyard!@#.png' }, nameCb);
    expect(nameCb).toHaveBeenCalledWith(null, expect.stringMatching(/\.png$/));

    mkdirSpy.mockRestore();
  });

  it('delegates authorized root Query resolver through resolvers/index.ts line 105', async () => {
    const queryFn = (resolvers.Query as any).bookingSlots;
    const res = await queryFn(
      null,
      { date: '2026-06-15' },
      { actor: { id: 'u1', tenantId: 't1', role: 'MANAGER' } },
      {}
    );
    expect(res).toHaveLength(4);
  });
});

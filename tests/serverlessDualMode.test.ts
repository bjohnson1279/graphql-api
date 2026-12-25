import os from 'os';
import path from 'path';
import { Readable } from 'stream';

const mockExpressProxy = jest.fn(async (event: any) => ({
  statusCode: 200,
  body: JSON.stringify({ ok: true, path: event.rawPath || event.path }),
}));

jest.mock('@codegenie/serverless-express', () => jest.fn(() => mockExpressProxy));

const mockStartServer = jest.fn(async (..._args: any[]) => ({ app: { fakeExpress: true } }));
jest.mock('../src/index', () => ({
  startServer: (...args: any[]) => mockStartServer(...args),
}));

const mockCronFns = {
  processNotificationQueue: jest.fn(async () => 'notif-ok'),
  queueVisitReminders: jest.fn(async () => ({ queued: 2 })),
  runHealthScoreCalculation: jest.fn(async () => 'health-ok'),
  runJobGeneration: jest.fn(async () => 'jobs-ok'),
  processAutoCharges: jest.fn(async () => ({ processed: 1 })),
  runLowStockInventory: jest.fn(async () => 'inv-ok'),
  runAutomatedFollowups: jest.fn(async () => 'follow-ok'),
};

jest.mock('../src/domains/comms/NotificationCron', () => ({
  processNotificationQueue: () => mockCronFns.processNotificationQueue(),
}));
jest.mock('../src/domains/comms/PreVisitNotificationCron', () => ({
  queueVisitReminders: () => mockCronFns.queueVisitReminders(),
}));
jest.mock('../src/domains/crm/HealthScoreCron', () => ({
  runHealthScoreCalculation: () => mockCronFns.runHealthScoreCalculation(),
}));
jest.mock('../src/domains/dispatch/JobGenerationCron', () => ({
  runJobGeneration: () => mockCronFns.runJobGeneration(),
}));
jest.mock('../src/domains/billing/autoCharge', () => ({
  processAutoCharges: () => mockCronFns.processAutoCharges(),
}));
jest.mock('../src/domains/dispatch/InventoryCron', () => ({
  runLowStockInventory: () => mockCronFns.runLowStockInventory(),
}));
jest.mock('../src/domains/sales/FollowUpCron', () => ({
  runAutomatedFollowups: () => mockCronFns.runAutomatedFollowups(),
}));

const mockAuthenticate = jest.fn();
jest.mock('../src/shared/auth/session', () => ({
  authenticate: (...args: any[]) => mockAuthenticate(...args),
}));

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(async (_client: any, cmd: any) => `https://signed.example.test/${cmd.input.Key}`),
}));

import { getPoolOptions } from '../src/shared/database';
import { handler as httpLambdaHandler, resetLambdaHandlerForTest } from '../src/lambda';
import { handler as workerLambdaHandler, resetWorkerStateForTest } from '../src/workerLambda';
import { LocalDiskStorage, S3Storage, getStorageAdapter, resetStorageAdapterForTest } from '../src/shared/storage';
import { eventBus } from '../src/domains/comms/eventBus';
import { handler as wsLambdaHandler } from '../src/wsLambda';

describe('GraphQL Dual-Mode Serverless (Docker + AWS Lambda)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...origEnv };
    resetLambdaHandlerForTest();
    resetWorkerStateForTest();
    resetStorageAdapterForTest();
  });

  afterAll(() => {
    process.env = origEnv;
  });

  it('adapts PostgreSQL pool sizing for server vs lambda mode', () => {
    delete process.env.RUNTIME_MODE;
    delete process.env.DB_POOL_MAX;
    expect(getPoolOptions().max).toBe(10);

    process.env.RUNTIME_MODE = 'lambda';
    expect(getPoolOptions().max).toBe(2);

    process.env.DB_POOL_MAX = '3';
    expect(getPoolOptions().max).toBe(3);
  });

  it('HTTP Lambda handler initializes Express+Apollo once with listen:false', async () => {
    const ctx: any = { callbackWaitsForEmptyEventLoop: true };
    const r1 = await httpLambdaHandler({ rawPath: '/graphql' }, ctx);
    const r2 = await httpLambdaHandler({ rawPath: '/health' }, ctx);

    expect(ctx.callbackWaitsForEmptyEventLoop).toBe(false);
    expect(mockStartServer).toHaveBeenCalledTimes(1);
    expect(mockStartServer).toHaveBeenCalledWith({ listen: false });
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
  });

  it('Worker Lambda handler dispatches all 7 EventBridge jobs and rejects unknown jobs', async () => {
    const jobs = [
      'notifications',
      'pre_visit_notifications',
      'health_scores',
      'job_generation',
      'auto_charge',
      'inventory_low_stock',
      'automated_followups',
    ] as const;

    for (const job of jobs) {
      const res = await workerLambdaHandler({ job });
      expect(res.ok).toBe(true);
      expect(res.job).toBe(job);
    }

    await expect(workerLambdaHandler({ job: 'bad_job' })).rejects.toThrow(/Unknown worker job/);
  });

  it('LocalDiskStorage and S3Storage adapters work cleanly', async () => {
    const tmpDir = path.join(os.tmpdir(), `crm-gql-storage-${Date.now()}`);
    const local = new LocalDiskStorage(tmpDir);
    await local.putObject('agreements/g1.pdf', Buffer.from('%PDF'));
    expect(await local.getSignedDownloadUrl('agreements/g1.pdf')).toBe('/uploads/agreements/g1.pdf');
    await local.deleteObject('agreements/g1.pdf');

    const send = jest.fn(async (cmd: any) =>
      cmd.constructor.name === 'GetObjectCommand' ? { Body: Readable.from(Buffer.from('ok')) } : {}
    );
    const s3 = new S3Storage({ bucket: 'crm-docs', prefix: 'gql', client: { send } as any });
    const uri = await s3.putObject('agreements/g1.pdf', Buffer.from('ok'), 'application/pdf');
    expect(uri).toBe('s3://crm-docs/gql/agreements/g1.pdf');
    expect(await s3.getObjectStream(uri)).not.toBeNull();
    expect(await s3.getSignedDownloadUrl(uri)).toContain('gql/agreements/g1.pdf');
    process.env.STORAGE_DRIVER = 'local';
    expect(getStorageAdapter().driver).toBe('local');
  });

  it('EventBus supports memory SSE and apigw-ws with 410 pruning + WebSocket Lambda', async () => {
    process.env.EVENT_BUS_DRIVER = 'memory';
    const writes: string[] = [];
    const fakeRes: any = { write: (s: string) => writes.push(s) };
    eventBus.addClient(fakeRes, 't-1');
    eventBus.broadcast('JOB_UPDATED', { id: 'j1' }, 't-1');
    expect(writes.length).toBe(1);
    eventBus.removeClient(fakeRes);

    process.env.EVENT_BUS_DRIVER = 'apigw-ws';
    process.env.WS_CONNECTIONS_TABLE = 'ws-connections';
    process.env.WS_API_ENDPOINT = 'https://ws.example.test/prod';

    const dynamoSend = jest.fn(async (cmd: any) =>
      cmd.constructor.name === 'QueryCommand'
        ? { Items: [{ connectionId: { S: 'c-1' } }, { connectionId: { S: 'c-stale' } }] }
        : {}
    );
    const apiGwSend = jest.fn(async (cmd: any) => {
      if (cmd.input.ConnectionId === 'c-stale') {
        throw Object.assign(new Error('Gone'), { name: 'GoneException', $metadata: { httpStatusCode: 410 } });
      }
      return {};
    });

    eventBus.configureForTest({ dynamoClient: { send: dynamoSend } as any, apiGwClient: { send: apiGwSend } as any });
    await eventBus.broadcast('ALERT', { ok: true }, 't-1');
    expect(apiGwSend).toHaveBeenCalledTimes(2);
    expect(dynamoSend).toHaveBeenCalledTimes(2);

    mockAuthenticate.mockResolvedValueOnce({ id: 'u-1', tenantId: 't-1' });
    const conn = await wsLambdaHandler({
      requestContext: { routeKey: '$connect', connectionId: 'c-new' },
      queryStringParameters: { token: 'jwt' },
    });
    expect(conn.statusCode).toBe(200);

    mockAuthenticate.mockRejectedValueOnce(new Error('Invalid'));
    expect(
      (await wsLambdaHandler({ requestContext: { routeKey: '$connect', connectionId: 'c-bad' } })).statusCode
    ).toBe(401);
    expect(
      (
        await wsLambdaHandler({
          requestContext: { routeKey: '$disconnect', connectionId: 'c-new' },
          queryStringParameters: { tenantId: 't-1' },
        })
      ).statusCode
    ).toBe(200);
    expect((await wsLambdaHandler({ requestContext: {} })).statusCode).toBe(400);
    expect((await wsLambdaHandler({ requestContext: { routeKey: '$default', connectionId: 'c-1' } })).statusCode).toBe(200);

    // Non-410 WebSocket error + missing env guards + unattributed broadcast
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const errApiGw = jest.fn(async () => {
      throw Object.assign(new Error('Throttle'), { $metadata: { httpStatusCode: 429 } });
    });
    eventBus.configureForTest({ dynamoClient: { send: dynamoSend } as any, apiGwClient: { send: errApiGw } as any });
    await eventBus.broadcast('ERR_EVT', { x: 1 }, 't-1');
    expect(consoleSpy).toHaveBeenCalled();
    eventBus.broadcast('IGNORED', {}, undefined);
    consoleSpy.mockRestore();

    delete process.env.WS_CONNECTIONS_TABLE;
    await expect(eventBus.registerWebSocketConnection('c1', 't1')).rejects.toThrow(/WS_CONNECTIONS_TABLE/);
    await eventBus.unregisterWebSocketConnection('c1', 't1');
    await eventBus.broadcast('NO_TABLE', {}, 't1');
    delete process.env.WS_API_ENDPOINT;
    eventBus.configureForTest({ dynamoClient: undefined, apiGwClient: undefined });
    expect(() => (eventBus as any).getApiGw()).toThrow(/WS_API_ENDPOINT/);

    // workerLambda detail.job + context + null context on httpLambda
    const detailRes = await workerLambdaHandler(
      { detail: { job: 'notifications' } },
      { callbackWaitsForEmptyEventLoop: true }
    );
    expect(detailRes.ok).toBe(true);
    await expect(httpLambdaHandler({ rawPath: '/health' }, null)).resolves.toMatchObject({ statusCode: 200 });
  });

  it('covers S3Storage and LocalDiskStorage edge branches and error paths', async () => {
    expect(() => new S3Storage({ bucket: '' })).toThrow(/STORAGE_S3_BUCKET/);

    const tmpDir = path.join(os.tmpdir(), `crm-gql-edge-${Date.now()}`);
    const local = new LocalDiskStorage(tmpDir);
    await local.putObject('docs/d1.txt', Buffer.from('hello'));
    const st = await local.getObjectStream('docs/d1.txt');
    expect(st).not.toBeNull();
    await new Promise<void>((resolve) => {
      st!.on('end', resolve);
      st!.resume();
    });
    expect(await local.getSignedUploadUrl()).toBeNull();
    await local.deleteObject('docs/d1.txt');
    expect(await local.getObjectStream('docs/d1.txt')).toBeNull();
    await expect(local.putObject('../bad.txt', Buffer.from('x'))).rejects.toThrow(/Invalid storage key/);

    const send = jest.fn(async (cmd: any) => {
      if (cmd.constructor.name === 'GetObjectCommand') {
        if (cmd.input.Key.includes('empty')) return { Body: undefined };
        if (cmd.input.Key.includes('bytes')) return { Body: { transformToByteArray: async () => new Uint8Array([1, 2]) } };
        if (cmd.input.Key.includes('missing')) throw Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' });
        throw new Error('AccessDenied');
      }
      return {};
    });

    const s3 = new S3Storage({ bucket: 'b', client: { send } as any });
    expect(await s3.getObjectStream('empty.pdf')).toBeNull();
    expect(await s3.getObjectStream('bytes.pdf')).not.toBeNull();
    expect(await s3.getObjectStream('missing.pdf')).toBeNull();
    await expect(s3.getObjectStream('denied.pdf')).rejects.toThrow('AccessDenied');
    expect(await s3.getSignedUploadUrl('photos/p.jpg', 'image/jpeg')).toContain('photos/p.jpg');
    await s3.deleteObject('plain.pdf');

    process.env.STORAGE_DRIVER = 's3';
    process.env.STORAGE_S3_BUCKET = 'b';
    resetStorageAdapterForTest();
    expect(getStorageAdapter().driver).toBe('s3');
    expect(getStorageAdapter().driver).toBe('s3');
  });
});

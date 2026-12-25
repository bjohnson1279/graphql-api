import serverlessExpress from '@codegenie/serverless-express';
import { startServer } from './index';

type LambdaProxy = (event: any, context: any) => Promise<any>;

let proxyPromise: Promise<LambdaProxy> | null = null;

async function getProxy(): Promise<LambdaProxy> {
  if (!proxyPromise) {
    process.env.RUNTIME_MODE ||= 'lambda';
    process.env.ENABLE_BACKGROUND_JOBS ||= 'false';
    proxyPromise = startServer({ listen: false }).then(({ app }) =>
      serverlessExpress({ app }) as LambdaProxy
    );
  }
  return proxyPromise;
}

export async function handler(event: any, context: any) {
  if (context && typeof context === 'object') {
    context.callbackWaitsForEmptyEventLoop = false;
  }
  const proxy = await getProxy();
  return proxy(event, context);
}

export function resetLambdaHandlerForTest() {
  proxyPromise = null;
}

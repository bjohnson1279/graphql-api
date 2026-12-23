/**
 * Prints every REST route this API serves as JSON: [{ "method": "GET", "path": "/api/v1/jobs/:id" }].
 * The parent repo's CI compares this list with shared/contracts/openapi.yaml (OpenAPI drift check).
 * Boots the app without listening and without background jobs; no database or Redis is contacted.
 *
 *   npx ts-node --transpile-only scripts/dump-routes.ts routes.json   (or no argument to print to stdout)
 */
process.env.ENABLE_BACKGROUND_JOBS = 'false';
process.env.DATABASE_ISOLATION_REQUIRED = 'false';
// Placeholders for settings some modules read at import time. Nothing connects with them.
for (const name of ['DATABASE_URL', 'AUTH_DATABASE_URL', 'WORKER_DATABASE_URL']) {
  process.env[name] ||= 'postgresql://routes:routes@127.0.0.1:1/routes';
}
for (const name of ['JWT_SECRET', 'UNSUBSCRIBE_SECRET', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']) {
  process.env[name] ||= 'route-dump-placeholder';
}
process.env.REDIS_URL ||= 'redis://127.0.0.1:1';

type Layer = {
  route?: { path: string | string[]; methods: Record<string, boolean> };
  name?: string;
  mountPath?: unknown;
  handle?: { stack?: Layer[] };
};

// Express 5 layers keep only a compiled matcher, not the path they were mounted
// on, so record it as each router is mounted (before the app is loaded).
const routerPrototype = (require('express') as typeof import('express')).Router.prototype as any;
const originalUse = routerPrototype.use;
routerPrototype.use = function (this: { stack: Layer[] }, ...args: unknown[]) {
  const before = this.stack.length;
  const result = originalUse.apply(this, args);
  const path = typeof args[0] === 'function' ? '/' : args[0];
  for (const layer of this.stack.slice(before)) layer.mountPath = path;
  return result;
};

/** The literal prefix a router was mounted on; "" for the root. */
function mountPath(layer: Layer): string {
  const path = layer.mountPath;
  if (typeof path !== 'string' || /[()[\]{}*+?|$:]/.test(path)) {
    throw new Error(`Cannot read mount path from ${String(path)}`);
  }
  return path.replace(/\/$/, '');
}

function collect(stack: Layer[], prefix: string, out: { method: string; path: string }[]) {
  for (const layer of stack) {
    if (layer.route) {
      for (const routePath of [layer.route.path].flat()) {
        for (const method of Object.keys(layer.route.methods)) {
          if (method === '_all') continue;
          out.push({ method: method.toUpperCase(), path: prefix + routePath });
        }
      }
    } else if (layer.name === 'router' && layer.handle?.stack) {
      collect(layer.handle.stack, prefix + mountPath(layer), out);
    }
  }
}

async function main() {
  // Required after the environment above is in place.
  const { startServer } = require('../src/index') as typeof import('../src/index');
  const { app, fastify, server } = await startServer({ listen: false });
  const found: { method: string; path: string }[] = [];
  collect((app as any).router.stack, '', found);
  const seen = new Set<string>();
  const routes = found
    .filter((r) => r.method !== 'HEAD' && r.method !== 'OPTIONS')
    .map((r) => ({ method: r.method, path: r.path.length > 1 ? r.path.replace(/\/$/, '') : r.path }))
    .filter((r) => !seen.has(`${r.method} ${r.path}`) && seen.add(`${r.method} ${r.path}`))
    .sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
  const json = JSON.stringify(routes, null, 1) + '\n';
  // A file keeps the output clean of anything the server logs to stdout while booting.
  if (process.argv[2]) require('node:fs').writeFileSync(process.argv[2], json);
  else process.stdout.write(json);
  await Promise.allSettled([server.stop(), fastify.close()]);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

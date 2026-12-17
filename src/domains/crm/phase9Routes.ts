import { Router } from 'express';
import { callbackActor, CallbackError, phase9Command } from './phase9Service';

function makeRouter(
  rpc: 'fleet_api' | 'triage_api' | 'voip_api' | 'offline_sync_api',
  defs: Array<['get' | 'post', string, string]>
) {
  const router = Router();
  for (const [method, url, action] of defs) {
    router[method](url, async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        res.json(await phase9Command(rpc, callbackActor(req.headers.authorization), action, { ...(method === 'get' ? req.query : req.body), ...req.params }));
      } catch (error) {
        const e = error instanceof CallbackError ? error : new CallbackError(500, 'Request failed');
        res.status(e.status).json({ error: e.message });
      }
    });
  }
  return router;
}

export const fleetRoutes = makeRouter('fleet_api', [
  ['get', '/vehicles', 'list_vehicles'],
  ['post', '/vehicles', 'create_vehicle'],
  ['get', '/maintenance', 'list_maintenance'],
  ['post', '/vehicles/:id/maintenance', 'log_maintenance'],
  ['post', '/vehicles/:id/telematics', 'ingest_telematics'],
  ['get', '/dashboard', 'dashboard'],
]);

export const triageRoutes = makeRouter('triage_api', [
  ['get', '/articles', 'list_articles'],
  ['post', '/articles', 'upsert_article'],
  ['post', '/message', 'triage'],
  ['post', '/sessions/:id/handoff', 'handoff_to_csr'],
  ['get', '/sessions', 'list_sessions'],
]);

export const voipRoutes = makeRouter('voip_api', [
  ['get', '/config', 'dialer_config'],
  ['post', '/calls', 'initiate_call'],
  ['post', '/calls/:id/complete', 'complete_call'],
  ['get', '/calls', 'list_calls'],
]);

export const offlineSyncRoutes = makeRouter('offline_sync_api', [
  ['get', '/map-packs', 'list_map_packs'],
  ['post', '/map-packs', 'upsert_map_pack'],
  ['post', '/route-bundle', 'prepare_route_bundle'],
  ['get', '/route-bundle', 'get_route_bundle'],
  ['post', '/events', 'sync_events'],
]);

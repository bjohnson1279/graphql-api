import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, phase9Command } from './phase9Service';

async function run(
  rpc: 'fleet_api' | 'triage_api' | 'voip_api' | 'offline_sync_api',
  ctx: { authorization?: string },
  action: string,
  input: Record<string, unknown>
) {
  try {
    return await phase9Command(rpc, callbackActor(ctx?.authorization), action, input);
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Phase 9 operation failed');
    throw new GraphQLError(e.message, {
      extensions: { status: e.status, code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'PHASE9_ERROR' },
    });
  }
}

export const phase9Resolvers = {
  Query: {
    fleetVehicles: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('fleet_api', ctx, 'list_vehicles', args),
    fleetMaintenanceLogs: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('fleet_api', ctx, 'list_maintenance', args),
    fleetDashboard: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('fleet_api', ctx, 'dashboard', args),
    triageArticles: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('triage_api', ctx, 'list_articles', args),
    triageSessions: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('triage_api', ctx, 'list_sessions', args),
    voipDialerConfig: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('voip_api', ctx, 'dialer_config', args),
    voipCalls: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('voip_api', ctx, 'list_calls', args),
    offlineMapPacks: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('offline_sync_api', ctx, 'list_map_packs', args),
    offlineRouteBundle: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run('offline_sync_api', ctx, 'get_route_bundle', args),
  },
  Mutation: {
    fleetCommand: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      if (!['create_vehicle', 'log_maintenance', 'ingest_telematics'].includes(action)) throw new GraphQLError('Unknown fleet action');
      return run('fleet_api', ctx, action, input);
    },
    triageCommand: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      if (!['upsert_article', 'triage', 'handoff_to_csr'].includes(action)) throw new GraphQLError('Unknown triage action');
      return run('triage_api', ctx, action, input);
    },
    voipCommand: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      if (!['initiate_call', 'complete_call'].includes(action)) throw new GraphQLError('Unknown voip action');
      return run('voip_api', ctx, action, input);
    },
    offlineSyncCommand: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      if (!['upsert_map_pack', 'prepare_route_bundle', 'sync_events'].includes(action)) throw new GraphQLError('Unknown offline_sync action');
      return run('offline_sync_api', ctx, action, input);
    },
  },
};

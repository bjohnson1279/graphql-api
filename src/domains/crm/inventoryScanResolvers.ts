import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, inventoryScanCommand } from './inventoryScanService';

async function run(ctx: { authorization?: string }, action: string, input: Record<string, unknown>) {
  try {
    return await inventoryScanCommand(callbackActor(ctx?.authorization), action, input);
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Inventory scan request failed');
    throw new GraphQLError(e.message, {
      extensions: {
        status: e.status,
        code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'INVENTORY_SCAN_ERROR',
      },
    });
  }
}

export const inventoryScanResolvers = {
  Query: {
    inventoryBarcodeLookup: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'lookup_barcode', args),
    inventoryScanHistory: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'list_scans', args),
  },
  Mutation: {
    inventoryScanCommand: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      if (!['assign_barcode', 'scan_consume'].includes(action)) {
        throw new GraphQLError('Unknown inventory scan action');
      }
      return run(ctx, action, input);
    },
  },
};

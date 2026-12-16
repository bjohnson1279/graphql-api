import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, pricingCommand } from './pricingService';

async function run(ctx: { authorization?: string }, action: string, input: Record<string, unknown>) {
  try {
    return await pricingCommand(callbackActor(ctx?.authorization), action, input);
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Pricing request failed');
    throw new GraphQLError(e.message, {
      extensions: {
        status: e.status,
        code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'PRICING_ERROR',
      },
    });
  }
}

export const pricingResolvers = {
  Query: {
    pricingRules: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'list_rules', args),
    pricingMarginAnalytics: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'margin_analytics', args),
  },
  Mutation: {
    pricingCommand: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      if (!['upsert_rule', 'recommend'].includes(action)) {
        throw new GraphQLError('Unknown pricing action');
      }
      return run(ctx, action, input);
    },
  },
};

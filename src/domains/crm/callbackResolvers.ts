import { GraphQLError } from 'graphql';
import { callbackActor, callbackCommand, CallbackError } from './callbackService';

const run = async (context: { authorization?: string }, action: string, input: Record<string, unknown>) => {
  try { return await callbackCommand(callbackActor(context.authorization), action, input); }
  catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Callback operation failed');
    throw new GraphQLError(e.message, { extensions: { code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'CALLBACK_ERROR', status: e.status } });
  }
};
export const callbackResolvers = {
  Query: {
    callbacks: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'list', args),
    callback: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'get', args),
    callbackOptions: (_: unknown, __: unknown, ctx: { authorization?: string }) => run(ctx, 'options', {}),
    callbackSettings: (_: unknown, __: unknown, ctx: { authorization?: string }) => run(ctx, 'settings', {}),
    warrantyPolicies: (_: unknown, __: unknown, ctx: { authorization?: string }) => run(ctx, 'policies', {}),
    callbackReport: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'report', args),
  },
  Mutation: {
    createCallback: (_: unknown, { input }: { input: Record<string, unknown> }, ctx: { authorization?: string }) => run(ctx, 'create', input),
    updateCallback: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      const allowed = ['assess','decision','quote','visit','visit_cost','visit_update','outcome','resolve','reopen','cancel','reply','accept_quote','attachment'];
      if (!allowed.includes(action)) throw new GraphQLError('Unknown callback action');
      return run(ctx, action, input);
    },
    createWarrantyPolicy: (_: unknown, { input }: { input: Record<string, unknown> }, ctx: { authorization?: string }) => run(ctx, 'create_policy', input),
    assignWarrantyPolicy: (_: unknown, { input }: { input: Record<string, unknown> }, ctx: { authorization?: string }) => run(ctx, 'assign_policy', input),
    setCallbacksEnabled: (_: unknown, { enabled }: { enabled: boolean }, ctx: { authorization?: string }) => run(ctx, 'settings', { enabled }),
  }
};

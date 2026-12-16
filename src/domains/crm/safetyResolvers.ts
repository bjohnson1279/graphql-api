import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, safetyCommand } from './safetyService';

type Ctx = { authorization?: string };

async function run(ctx: Ctx, action: string, input: Record<string, unknown>) {
  try {
    return await safetyCommand(callbackActor(ctx?.authorization), action, input);
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Safety request failed');
    throw new GraphQLError(e.message, {
      extensions: {
        status: e.status,
        code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'SAFETY_ERROR',
      },
    });
  }
}

// Feature #27: OSHA/EPA safety checklists. Policy lives in PostgreSQL safety_api.
export const safetyResolvers = {
  Query: {
    safetyChecklists: (_: unknown, args: Record<string, unknown>, ctx: Ctx) => run(ctx, 'checklists', args),
    safetyRequirements: (_: unknown, args: Record<string, unknown>, ctx: Ctx) => run(ctx, 'requirements', args),
    safetyLogs: (_: unknown, args: Record<string, unknown>, ctx: Ctx) => run(ctx, 'logs', args),
    safetyLog: (_: unknown, args: Record<string, unknown>, ctx: Ctx) => run(ctx, 'log', args),
    safetySummary: (_: unknown, args: Record<string, unknown>, ctx: Ctx) => run(ctx, 'summary', args),
  },
  Mutation: {
    saveSafetyChecklist: (_: unknown, { input }: { input: Record<string, unknown> }, ctx: Ctx) =>
      run(ctx, 'save_checklist', input || {}),
    submitSafetyLog: (_: unknown, { job_id, input }: { job_id: string; input: Record<string, unknown> }, ctx: Ctx) =>
      run(ctx, 'submit', { ...(input || {}), job_id }),
  },
};

import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, safetyCommand } from './safetyService';

async function run(ctx: { authorization?: string }, action: string, input: Record<string, unknown>) {
  try {
    return await safetyCommand(callbackActor(ctx?.authorization), action, input);
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Safety checklist request failed');
    throw new GraphQLError(e.message, {
      extensions: {
        status: e.status,
        code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'SAFETY_ERROR',
      },
    });
  }
}

export const safetyResolvers = {
  Query: {
    safetyChecklists: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'list_checklists', args),
    jobSafetyLogs: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'list_logs', args),
    jobSafetyGate: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'job_gate', args),
    safetyComplianceDashboard: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'compliance_dashboard', args),
  },
  Mutation: {
    safetyCommand: (_: unknown, { action, input }: { action: string; input: Record<string, unknown> }, ctx: { authorization?: string }) => {
      if (!['create_checklist', 'retire_checklist', 'submit_log', 'verify'].includes(action)) {
        throw new GraphQLError('Unknown safety action');
      }
      return run(ctx, action, input);
    },
  },
};

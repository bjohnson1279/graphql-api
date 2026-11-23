import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, playbookCommand } from './playbookService';

async function run(ctx: { authorization?: string }, action: string, input: Record<string, unknown>) {
  try {
    return await playbookCommand(callbackActor(ctx?.authorization), action, input);
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Playbook request failed');
    throw new GraphQLError(e.message, {
      extensions: {
        status: e.status,
        code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'PLAYBOOK_ERROR',
      },
    });
  }
}

export const playbookResolvers = {
  Query: {
    playbookRuns: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'list', args),
    playbookRun: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'get', args),
    playbookSettings: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'settings', args),
    playbookOptions: (_: unknown, args: Record<string, unknown>, ctx: { authorization?: string }) => run(ctx, 'options', args),
  },
  Mutation: {
    playbookCommand: async (
      _: unknown,
      { action, input }: { action: string; input: Record<string, unknown> },
      ctx: { authorization?: string }
    ) => {
      if (
        ![
          'settings',
          'save_brief',
          'publish_template',
          'retire_template',
          'assign_template',
          'completion_check',
          'start_run',
          'acknowledge',
          'save_run',
          'submit',
          'review',
        ].includes(action)
      ) {
        throw new GraphQLError('Unknown playbook action');
      }
      return run(ctx, action, input);
    },
  },
};

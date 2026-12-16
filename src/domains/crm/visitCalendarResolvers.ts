import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, visitCalendarCommand } from './visitCalendarService';

type Ctx = { authorization?: string };

async function run(ctx: Ctx, action: string, input: Record<string, unknown>) {
  try {
    return await visitCalendarCommand(callbackActor(ctx?.authorization), action, input);
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Visit calendar request failed');
    throw new GraphQLError(e.message, {
      extensions: {
        status: e.status,
        code: e.status === 401 ? 'UNAUTHENTICATED' : e.status === 403 ? 'FORBIDDEN' : 'VISIT_CALENDAR_ERROR',
      },
    });
  }
}

// Feature #24: projected recurring visits and visit reminder settings.
// Policy lives in PostgreSQL visit_calendar_api.
export const visitCalendarResolvers = {
  Query: {
    projectedVisits: (_: unknown, args: Record<string, unknown>, ctx: Ctx) => run(ctx, 'projected', args),
    visitReminderSettings: (_: unknown, _args: unknown, ctx: Ctx) => run(ctx, 'settings', {}),
  },
  Mutation: {
    saveVisitReminderSettings: (_: unknown, { input }: { input: Record<string, unknown> }, ctx: Ctx) =>
      run(ctx, 'save_settings', input || {}),
  },
};

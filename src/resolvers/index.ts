import { GraphQLError } from 'graphql';
import { staffRoles } from '../shared/auth/session';
import { jobResolvers } from '../domains/dispatch/jobResolvers';
import { dispatchResolvers } from '../domains/dispatch/resolvers';
import { technicianResolvers } from '../domains/dispatch/technicianResolvers';
import { inventoryResolvers } from '../domains/dispatch/inventoryResolvers';
import { bookingResolvers } from '../domains/dispatch/bookingResolvers';

import { financeResolvers } from '../domains/billing/resolvers';
import { commissionResolvers } from '../domains/billing/commissionResolvers';

import { customerResolvers } from '../domains/crm/resolvers';
import { callbackResolvers } from '../domains/crm/callbackResolvers';
import { inspectionResolvers } from '../domains/crm/inspectionResolvers';
import { commercialResolvers } from '../domains/crm/commercialResolvers';
import { profitabilityResolvers } from '../domains/crm/profitabilityResolvers';
import { recurringResolvers } from '../domains/crm/recurringResolvers';
import { deviceResolvers } from '../domains/crm/deviceResolvers';
import { catalogResolvers } from '../domains/crm/catalogResolvers';
import { playbookResolvers } from '../domains/crm/playbookResolvers';
import { safetyResolvers } from '../domains/crm/safetyResolvers';
import { inventoryScanResolvers } from '../domains/crm/inventoryScanResolvers';
import { pricingResolvers } from '../domains/crm/pricingResolvers';
import { phase9Resolvers } from '../domains/crm/phase9Resolvers';
import { visitCalendarResolvers } from '../domains/crm/visitCalendarResolvers';
import { contractResolvers } from '../domains/crm/contractResolvers';
import { surveyResolvers } from '../domains/crm/surveyResolvers';

import { canvassResolvers } from '../domains/sales/resolvers';
import { agreementResolvers } from '../domains/sales/agreementResolvers';
import { marketingResolvers } from '../domains/sales/marketingResolvers';
import { territoryResolvers } from '../domains/sales/territoryResolvers';

import { hrResolvers } from '../domains/hr/resolvers';
import { analyticsResolvers } from '../domains/analytics/resolvers';
import { chatResolvers } from '../domains/comms/chatResolvers';

export const resolvers = {
  Query: {
    ...callbackResolvers.Query,
    ...inspectionResolvers.Query,
    ...deviceResolvers.Query,
    ...recurringResolvers.Query,
    ...profitabilityResolvers.Query,
    ...commercialResolvers.Query,
    ...catalogResolvers.Query,
    ...playbookResolvers.Query,
    ...safetyResolvers.Query,
    ...inventoryScanResolvers.Query,
    ...pricingResolvers.Query,
    ...phase9Resolvers.Query,
    ...visitCalendarResolvers.Query,
    ...bookingResolvers.Query,
    ...jobResolvers.Query,
    ...contractResolvers.Query,
    ...commissionResolvers.Query,
    ...customerResolvers.Query,
    ...surveyResolvers.Query,
    ...canvassResolvers.Query,
    ...technicianResolvers.Query,
    ...hrResolvers.Query,
    ...analyticsResolvers.Query,
    ...financeResolvers.Query,
    ...agreementResolvers.Query,
    ...marketingResolvers.Query,
    ...inventoryResolvers.Query,
    ...territoryResolvers.Query,
    ...chatResolvers.Query,
  },
  Mutation: {
    ...callbackResolvers.Mutation,
    ...inspectionResolvers.Mutation,
    ...deviceResolvers.Mutation,
    ...recurringResolvers.Mutation,
    ...profitabilityResolvers.Mutation,
    ...commercialResolvers.Mutation,
    ...catalogResolvers.Mutation,
    ...playbookResolvers.Mutation,
    ...safetyResolvers.Mutation,
    ...inventoryScanResolvers.Mutation,
    ...pricingResolvers.Mutation,
    ...phase9Resolvers.Mutation,
    ...visitCalendarResolvers.Mutation,
    ...bookingResolvers.Mutation,
    ...jobResolvers.Mutation,
    ...canvassResolvers.Mutation,
    ...technicianResolvers.Mutation,
    ...hrResolvers.Mutation,
    ...financeResolvers.Mutation,
    ...dispatchResolvers.Mutation,
    ...agreementResolvers.Mutation,
    ...marketingResolvers.Mutation,
    ...inventoryResolvers.Mutation,
    ...territoryResolvers.Mutation,
    ...chatResolvers.Mutation,
    ...analyticsResolvers.Mutation,
    ...surveyResolvers.Mutation,
  },


  PurchaseOrder: inventoryResolvers.PurchaseOrder,
  ChemicalApplicationLog: inventoryResolvers.ChemicalApplicationLog,
  Territory: territoryResolvers.Territory,
  DoNotKnockRecord: territoryResolvers.DoNotKnockRecord,
  CanvassPin: territoryResolvers.CanvassPin,
};

// HTTP authentication establishes a current actor; root-field authorization also
// applies to aliases, batched selections, and multipart upload mutations.
for (const root of ['Query', 'Mutation'] as const) {
  const canonical = new Set([callbackResolvers, inspectionResolvers, deviceResolvers, recurringResolvers, profitabilityResolvers, commercialResolvers, catalogResolvers, playbookResolvers, safetyResolvers, inventoryScanResolvers, pricingResolvers, phase9Resolvers, visitCalendarResolvers, jobResolvers].flatMap(domain => Object.keys((domain as any)[root] || {})));
  const manager = new Set([hrResolvers, financeResolvers, inventoryResolvers, marketingResolvers, commissionResolvers].flatMap(domain => Object.keys((domain as any)[root] || {})));
  const fields = resolvers[root] as Record<string, any>;
  for (const [name, resolve] of Object.entries(fields)) {
    fields[name] = (source: any, args: any, context: any, info: any) => {
      const actor = context?.actor;
      if (!actor) throw new GraphQLError('Sign in is required', { extensions: { code: 'UNAUTHENTICATED' } });
      const roles = manager.has(name) ? ['SUPER_ADMIN','MANAGER'] : staffRoles;
      if (!canonical.has(name) && !roles.includes(actor.role)) throw new GraphQLError('Insufficient permissions', { extensions: { code: 'FORBIDDEN' } });
      return resolve(source, args, context, info);
    };
  }
}

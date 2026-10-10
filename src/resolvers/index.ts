import { jobResolvers } from '../domains/dispatch/jobResolvers';
import { dispatchResolvers } from '../domains/dispatch/resolvers';
import { technicianResolvers } from '../domains/dispatch/technicianResolvers';
import { inventoryResolvers } from '../domains/dispatch/inventoryResolvers';
import { bookingResolvers } from '../domains/dispatch/bookingResolvers';

import { financeResolvers } from '../domains/billing/resolvers';
import { commissionResolvers } from '../domains/billing/commissionResolvers';

import { customerResolvers } from '../domains/crm/resolvers';
import { callbackResolvers } from '../domains/crm/callbackResolvers';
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

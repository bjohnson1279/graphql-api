import { jobResolvers } from '../domains/dispatch/jobResolvers';
import { dispatchResolvers } from '../domains/dispatch/resolvers';
import { technicianResolvers } from '../domains/dispatch/technicianResolvers';
import { inventoryResolvers } from '../domains/dispatch/inventoryResolvers';

import { financeResolvers } from '../domains/billing/resolvers';
import { commissionResolvers } from '../domains/billing/commissionResolvers';

import { customerResolvers } from '../domains/crm/resolvers';
import { contractResolvers } from '../domains/crm/contractResolvers';

import { canvassResolvers } from '../domains/sales/resolvers';
import { agreementResolvers } from '../domains/sales/agreementResolvers';
import { marketingResolvers } from '../domains/sales/marketingResolvers';

import { hrResolvers } from '../domains/hr/resolvers';
import { analyticsResolvers } from '../domains/analytics/resolvers';

export const resolvers = {
  Query: {
    ...jobResolvers.Query,
    ...contractResolvers.Query,
    ...commissionResolvers.Query,
    ...customerResolvers.Query,
    ...canvassResolvers.Query,
    ...technicianResolvers.Query,
    ...hrResolvers.Query,
    ...analyticsResolvers.Query,
    ...financeResolvers.Query,
    ...agreementResolvers.Query,
    ...marketingResolvers.Query,
    ...inventoryResolvers.Query,
  },
  Mutation: {
    ...jobResolvers.Mutation,
    ...canvassResolvers.Mutation,
    ...technicianResolvers.Mutation,
    ...hrResolvers.Mutation,
    ...financeResolvers.Mutation,
    ...dispatchResolvers.Mutation,
    ...agreementResolvers.Mutation,
    ...marketingResolvers.Mutation,
    ...inventoryResolvers.Mutation,
  },
  PurchaseOrder: inventoryResolvers.PurchaseOrder,
};

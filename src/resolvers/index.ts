import { jobResolvers } from './jobResolvers';
import { contractResolvers } from './contractResolvers';
import { commissionResolvers } from './commissionResolvers';
import { customerResolvers } from './customerResolvers';
import { canvassResolvers } from './canvassResolvers';
import { technicianResolvers } from './technicianResolvers';
import { hrResolvers } from './hrResolvers';
import { analyticsResolvers } from './analyticsResolvers';
import { financeResolvers } from './financeResolvers';
import { dispatchResolvers } from './dispatchResolvers';
import { agreementResolvers } from './agreementResolvers';
import { marketingResolvers } from './marketingResolvers';
import { inventoryResolvers } from './inventoryResolvers';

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

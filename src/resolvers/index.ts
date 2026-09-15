import { jobResolvers } from './jobResolvers';
import { contractResolvers } from './contractResolvers';
import { commissionResolvers } from './commissionResolvers';

export const resolvers = {
  Query: {
    ...jobResolvers.Query,
    ...contractResolvers.Query,
    ...commissionResolvers.Query,
  },
  Mutation: {
    ...jobResolvers.Mutation,
  },
};

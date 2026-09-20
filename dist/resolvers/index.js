"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvers = void 0;
const jobResolvers_1 = require("./jobResolvers");
const contractResolvers_1 = require("./contractResolvers");
const commissionResolvers_1 = require("./commissionResolvers");
const customerResolvers_1 = require("./customerResolvers");
const canvassResolvers_1 = require("./canvassResolvers");
const technicianResolvers_1 = require("./technicianResolvers");
const hrResolvers_1 = require("./hrResolvers");
const analyticsResolvers_1 = require("./analyticsResolvers");
const financeResolvers_1 = require("./financeResolvers");
const dispatchResolvers_1 = require("./dispatchResolvers");
const agreementResolvers_1 = require("./agreementResolvers");
exports.resolvers = {
    Query: {
        ...jobResolvers_1.jobResolvers.Query,
        ...contractResolvers_1.contractResolvers.Query,
        ...commissionResolvers_1.commissionResolvers.Query,
        ...customerResolvers_1.customerResolvers.Query,
        ...canvassResolvers_1.canvassResolvers.Query,
        ...technicianResolvers_1.technicianResolvers.Query,
        ...hrResolvers_1.hrResolvers.Query,
        ...analyticsResolvers_1.analyticsResolvers.Query,
        ...financeResolvers_1.financeResolvers.Query,
        ...agreementResolvers_1.agreementResolvers.Query,
    },
    Mutation: {
        ...jobResolvers_1.jobResolvers.Mutation,
        ...canvassResolvers_1.canvassResolvers.Mutation,
        ...technicianResolvers_1.technicianResolvers.Mutation,
        ...hrResolvers_1.hrResolvers.Mutation,
        ...financeResolvers_1.financeResolvers.Mutation,
        ...dispatchResolvers_1.dispatchResolvers.Mutation,
        ...agreementResolvers_1.agreementResolvers.Mutation,
    },
};

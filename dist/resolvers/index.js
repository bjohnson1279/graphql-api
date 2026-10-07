"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvers = void 0;
const jobResolvers_1 = require("../domains/dispatch/jobResolvers");
const resolvers_1 = require("../domains/dispatch/resolvers");
const technicianResolvers_1 = require("../domains/dispatch/technicianResolvers");
const inventoryResolvers_1 = require("../domains/dispatch/inventoryResolvers");
const bookingResolvers_1 = require("../domains/dispatch/bookingResolvers");
const resolvers_2 = require("../domains/billing/resolvers");
const commissionResolvers_1 = require("../domains/billing/commissionResolvers");
const resolvers_3 = require("../domains/crm/resolvers");
const contractResolvers_1 = require("../domains/crm/contractResolvers");
const surveyResolvers_1 = require("../domains/crm/surveyResolvers");
const resolvers_4 = require("../domains/sales/resolvers");
const agreementResolvers_1 = require("../domains/sales/agreementResolvers");
const marketingResolvers_1 = require("../domains/sales/marketingResolvers");
const territoryResolvers_1 = require("../domains/sales/territoryResolvers");
const resolvers_5 = require("../domains/hr/resolvers");
const resolvers_6 = require("../domains/analytics/resolvers");
const chatResolvers_1 = require("../domains/comms/chatResolvers");
exports.resolvers = {
    Query: {
        ...bookingResolvers_1.bookingResolvers.Query,
        ...jobResolvers_1.jobResolvers.Query,
        ...contractResolvers_1.contractResolvers.Query,
        ...commissionResolvers_1.commissionResolvers.Query,
        ...resolvers_3.customerResolvers.Query,
        ...surveyResolvers_1.surveyResolvers.Query,
        ...resolvers_4.canvassResolvers.Query,
        ...technicianResolvers_1.technicianResolvers.Query,
        ...resolvers_5.hrResolvers.Query,
        ...resolvers_6.analyticsResolvers.Query,
        ...resolvers_2.financeResolvers.Query,
        ...agreementResolvers_1.agreementResolvers.Query,
        ...marketingResolvers_1.marketingResolvers.Query,
        ...inventoryResolvers_1.inventoryResolvers.Query,
        ...territoryResolvers_1.territoryResolvers.Query,
        ...chatResolvers_1.chatResolvers.Query,
    },
    Mutation: {
        ...bookingResolvers_1.bookingResolvers.Mutation,
        ...jobResolvers_1.jobResolvers.Mutation,
        ...resolvers_4.canvassResolvers.Mutation,
        ...technicianResolvers_1.technicianResolvers.Mutation,
        ...resolvers_5.hrResolvers.Mutation,
        ...resolvers_2.financeResolvers.Mutation,
        ...resolvers_1.dispatchResolvers.Mutation,
        ...agreementResolvers_1.agreementResolvers.Mutation,
        ...marketingResolvers_1.marketingResolvers.Mutation,
        ...inventoryResolvers_1.inventoryResolvers.Mutation,
        ...territoryResolvers_1.territoryResolvers.Mutation,
        ...chatResolvers_1.chatResolvers.Mutation,
        ...resolvers_6.analyticsResolvers.Mutation,
        ...surveyResolvers_1.surveyResolvers.Mutation,
    },
    PurchaseOrder: inventoryResolvers_1.inventoryResolvers.PurchaseOrder,
    ChemicalApplicationLog: inventoryResolvers_1.inventoryResolvers.ChemicalApplicationLog,
    Territory: territoryResolvers_1.territoryResolvers.Territory,
    DoNotKnockRecord: territoryResolvers_1.territoryResolvers.DoNotKnockRecord,
    CanvassPin: territoryResolvers_1.territoryResolvers.CanvassPin,
};

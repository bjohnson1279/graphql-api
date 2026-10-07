"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const default_1 = require("@apollo/server/plugin/landingPage/default");
const server_1 = require("@apollo/server");
const express4_1 = require("@apollo/server/express4");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const graphql_upload_minimal_1 = require("graphql-upload-minimal");
const typeDefs_1 = require("./typeDefs");
const resolvers_1 = require("./resolvers");
const rateLimiter_1 = require("./shared/middleware/rateLimiter");
const usageMetering_1 = require("./shared/middleware/usageMetering");
const auditMiddleware_1 = require("./shared/middleware/auditMiddleware");
// Domain imports
const NotificationCron_1 = require("./domains/comms/NotificationCron");
const HealthScoreCron_1 = require("./domains/crm/HealthScoreCron");
const JobGenerationCron_1 = require("./domains/dispatch/JobGenerationCron");
const PreVisitNotificationCron_1 = require("./domains/comms/PreVisitNotificationCron");
const twilioRoutes_1 = __importDefault(require("./domains/comms/twilioRoutes"));
const canvassRoutes_1 = __importDefault(require("./domains/sales/canvassRoutes"));
const agreementRoutes_1 = __importDefault(require("./domains/sales/agreementRoutes"));
const contractRoutes_1 = __importDefault(require("./domains/crm/contractRoutes"));
const customerRoutes_1 = __importDefault(require("./domains/crm/customerRoutes"));
const financeRoutes_1 = __importDefault(require("./domains/billing/financeRoutes"));
const hrRoutes_1 = __importDefault(require("./domains/hr/hrRoutes"));
const jobRoutes_1 = __importDefault(require("./domains/dispatch/jobRoutes"));
const routingRoutes_1 = __importDefault(require("./domains/dispatch/routingRoutes"));
const technicianRoutes_1 = __importDefault(require("./domains/dispatch/technicianRoutes"));
const routes_1 = __importDefault(require("./domains/dispatch/routes"));
const propertyRoutes_1 = __importDefault(require("./domains/dispatch/propertyRoutes"));
const analyticsRoutes_1 = __importDefault(require("./domains/analytics/analyticsRoutes"));
const eventBus_1 = require("./domains/comms/eventBus");
const fastify_1 = __importDefault(require("fastify"));
const express_2 = __importDefault(require("@fastify/express"));
dotenv_1.default.config();
const startServer = async () => {
    const expressApp = (0, express_1.default)();
    const app = expressApp; // temp alias for routes
    const port = process.env.PORT || 8000;
    // Initialize cron jobs
    (0, NotificationCron_1.startNotificationCron)();
    (0, HealthScoreCron_1.startHealthScoreCron)();
    (0, JobGenerationCron_1.startJobGenerationCron)();
    (0, PreVisitNotificationCron_1.startPreVisitNotificationCron)();
    const server = new server_1.ApolloServer({
        typeDefs: typeDefs_1.typeDefs,
        resolvers: resolvers_1.resolvers,
        plugins: [(0, default_1.ApolloServerPluginLandingPageLocalDefault)()],
    });
    await server.start();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json());
    app.use(express_1.default.urlencoded({ extended: true }));
    app.set('trust proxy', 1);
    app.use('/api', rateLimiter_1.apiLimiter, usageMetering_1.usageMetering, auditMiddleware_1.auditMiddleware);
    app.use('/graphql', rateLimiter_1.apiLimiter, usageMetering_1.usageMetering, auditMiddleware_1.auditMiddleware);
    // REST routes
    app.use('/api/canvass', canvassRoutes_1.default);
    app.use('/api/contracts', contractRoutes_1.default);
    app.use('/api/customers', customerRoutes_1.default);
    app.use('/api/finance', financeRoutes_1.default);
    app.use('/api/hr', hrRoutes_1.default);
    app.use('/api/jobs', jobRoutes_1.default);
    app.use('/api/routing', routingRoutes_1.default);
    app.use('/api/technicians', technicianRoutes_1.default);
    app.use('/api/twilio', twilioRoutes_1.default);
    app.use('/api/agreements', agreementRoutes_1.default);
    app.use('/api/v1/dispatch', routes_1.default);
    app.use('/api/v1/properties', propertyRoutes_1.default);
    app.use('/api/analytics', analyticsRoutes_1.default);
    app.use('/uploads', express_1.default.static(path_1.default.join(__dirname, '../../express-api/uploads')));
    app.use('/graphql', (0, graphql_upload_minimal_1.graphqlUploadExpress)({ maxFileSize: 10000000, maxFiles: 10 }), (0, express4_1.expressMiddleware)(server));
    app.get('/api/events', (req, res) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();
        eventBus_1.eventBus.addClient(res);
        req.on('close', () => {
            eventBus_1.eventBus.removeClient(res);
        });
    });
    app.get('/health', (req, res) => {
        res.json({ status: 'ok', service: 'graphql-api' });
    });
    const fastify = (0, fastify_1.default)({ logger: true });
    await fastify.register(express_2.default);
    fastify.use(expressApp);
    fastify.listen({ port: typeof port === 'string' ? parseInt(port) : port, host: '0.0.0.0' }, () => {
        console.log(`Fastify/GraphQL Server ready at http://localhost:${port}/graphql`);
    });
};
startServer().catch((err) => {
    console.error('Error starting server:', err);
});

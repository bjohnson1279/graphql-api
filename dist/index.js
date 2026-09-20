"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const server_1 = require("@apollo/server");
const express4_1 = require("@apollo/server/express4");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const graphql_upload_minimal_1 = require("graphql-upload-minimal");
const typeDefs_1 = require("./typeDefs");
const resolvers_1 = require("./resolvers");
const twilioRoutes_1 = __importDefault(require("./routes/twilioRoutes"));
const NotificationCron_1 = require("./cron/NotificationCron");
const HealthScoreCron_1 = require("./cron/HealthScoreCron");
const canvassRoutes_1 = __importDefault(require("./routes/canvassRoutes"));
const contractRoutes_1 = __importDefault(require("./routes/contractRoutes"));
const customerRoutes_1 = __importDefault(require("./routes/customerRoutes"));
const financeRoutes_1 = __importDefault(require("./routes/financeRoutes"));
const hrRoutes_1 = __importDefault(require("./routes/hrRoutes"));
const jobRoutes_1 = __importDefault(require("./routes/jobRoutes"));
const routingRoutes_1 = __importDefault(require("./routes/routingRoutes"));
const technicianRoutes_1 = __importDefault(require("./routes/technicianRoutes"));
const agreementRoutes_1 = __importDefault(require("./routes/agreementRoutes"));
dotenv_1.default.config();
const startServer = async () => {
    const app = (0, express_1.default)();
    const port = process.env.PORT || 8000;
    // Initialize cron jobs
    (0, NotificationCron_1.startNotificationCron)();
    (0, HealthScoreCron_1.startHealthScoreCron)();
    const server = new server_1.ApolloServer({
        typeDefs: typeDefs_1.typeDefs,
        resolvers: resolvers_1.resolvers,
    });
    await server.start();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json());
    app.use(express_1.default.urlencoded({ extended: true }));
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
    app.use('/graphql', (0, graphql_upload_minimal_1.graphqlUploadExpress)({ maxFileSize: 10000000, maxFiles: 10 }), (0, express4_1.expressMiddleware)(server));
    app.get('/health', (req, res) => {
        res.json({ status: 'ok', service: 'graphql-api' });
    });
    app.listen(port, () => {
        console.log(`GraphQL API running on port ${port} at /graphql`);
    });
};
startServer().catch((err) => console.error(err));

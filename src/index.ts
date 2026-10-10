import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { graphqlUploadExpress } from 'graphql-upload-minimal';
import { typeDefs } from './typeDefs';
import { resolvers } from './resolvers';
import { apiLimiter } from './shared/middleware/rateLimiter';
import { usageMetering } from './shared/middleware/usageMetering';
import { auditMiddleware } from './shared/middleware/auditMiddleware';
// Domain imports
import { startNotificationCron } from './domains/comms/NotificationCron';
import { startHealthScoreCron } from './domains/crm/HealthScoreCron';
import { startJobGenerationCron } from './domains/dispatch/JobGenerationCron';
import { startPreVisitNotificationCron } from './domains/comms/PreVisitNotificationCron';

import twilioRoutes from './domains/comms/twilioRoutes';
import canvassRoutes from './domains/sales/canvassRoutes';
import agreementRoutes from './domains/sales/agreementRoutes';
import contractRoutes from './domains/crm/contractRoutes';
import customerRoutes from './domains/crm/customerRoutes';
import callbackRoutes from './domains/crm/callbackRoutes';
import financeRoutes from './domains/billing/financeRoutes';
import hrRoutes from './domains/hr/hrRoutes';
import jobRoutes from './domains/dispatch/jobRoutes';
import routingRoutes from './domains/dispatch/routingRoutes';
import technicianRoutes from './domains/dispatch/technicianRoutes';
import dispatchRoutes from './domains/dispatch/routes';
import propertyRoutes from './domains/dispatch/propertyRoutes';
import analyticsRoutes from './domains/analytics/analyticsRoutes';
import { eventBus } from './domains/comms/eventBus';

import fastifyLib from 'fastify';
import fastifyExpress from '@fastify/express';

dotenv.config();

const startServer = async () => {
  const expressApp = express();
  const app = expressApp; // temp alias for routes
  const port = process.env.PORT || 8000;

  // Initialize cron jobs
  startNotificationCron();
  startHealthScoreCron();
  startJobGenerationCron();
  startPreVisitNotificationCron();

  const server = new ApolloServer({
    typeDefs,
    resolvers,
    plugins: [ApolloServerPluginLandingPageLocalDefault()],
  });

  await server.start();

  app.use(cors());
  app.use(express.json({ limit: '1500kb' }));
  app.use(express.urlencoded({ extended: true }));
  
  app.set('trust proxy', 1);
  app.use('/api', apiLimiter, usageMetering, auditMiddleware);
  app.use('/graphql', apiLimiter, usageMetering, auditMiddleware);

  // REST routes
  app.use('/api/canvass', canvassRoutes);
  app.use('/api/contracts', contractRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/v1/callbacks', callbackRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/hr', hrRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/routing', routingRoutes);
  app.use('/api/technicians', technicianRoutes);
  app.use('/api/twilio', twilioRoutes);
  app.use('/api/agreements', agreementRoutes);
  app.use('/api/v1/dispatch', dispatchRoutes);
  app.use('/api/v1/properties', propertyRoutes);
  app.use('/api/analytics', analyticsRoutes);

  app.use('/uploads', express.static(path.join(__dirname, '../../express-api/uploads')));
  
  app.use(
    '/graphql',
    graphqlUploadExpress({ maxFileSize: 10000000, maxFiles: 10 }),
    expressMiddleware(server, { context: async ({ req }) => ({ authorization: req.headers.authorization }) })
  );

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    eventBus.addClient(res);

    req.on('close', () => {
      eventBus.removeClient(res);
    });
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'graphql-api' });
  });

  const fastify = fastifyLib({ logger: true });
  await fastify.register(fastifyExpress);
  fastify.use(expressApp);

  fastify.listen({ port: typeof port === 'string' ? parseInt(port) : port, host: '0.0.0.0' }, () => {
    console.log(`Fastify/GraphQL Server ready at http://localhost:${port}/graphql`);
  });
};

startServer().catch((err) => {
  console.error('Error starting server:', err);
});

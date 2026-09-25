import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { graphqlUploadExpress } from 'graphql-upload-minimal';
import { typeDefs } from './typeDefs';
import { resolvers } from './resolvers';
import twilioRoutes from './routes/twilioRoutes';
import { startNotificationCron } from './cron/NotificationCron';
import { startHealthScoreCron } from './cron/HealthScoreCron';
import { startJobGenerationCron } from './cron/JobGenerationCron';
import canvassRoutes from './routes/canvassRoutes';
import contractRoutes from './routes/contractRoutes';
import customerRoutes from './routes/customerRoutes';
import financeRoutes from './routes/financeRoutes';
import hrRoutes from './routes/hrRoutes';
import jobRoutes from './routes/jobRoutes';
import routingRoutes from './routes/routingRoutes';
import technicianRoutes from './routes/technicianRoutes';
import agreementRoutes from './routes/agreementRoutes';
import dispatchRoutes from './routes/dispatchRoutes';
import propertyRoutes from './routes/propertyRoutes';
import { eventBus } from './services/eventBus';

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

  const server = new ApolloServer({
    typeDefs,
    resolvers,
  });

  await server.start();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  
  // REST routes
  app.use('/api/canvass', canvassRoutes);
  app.use('/api/contracts', contractRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/hr', hrRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/routing', routingRoutes);
  app.use('/api/technicians', technicianRoutes);
  app.use('/api/twilio', twilioRoutes);
  app.use('/api/agreements', agreementRoutes);
  app.use('/api/v1/dispatch', dispatchRoutes);
  app.use('/api/v1/properties', propertyRoutes);

  app.use('/uploads', express.static(require('path').join(__dirname, '../../express-api/uploads')));
  
  app.use(
    '/graphql',
    graphqlUploadExpress({ maxFileSize: 10000000, maxFiles: 10 }),
    expressMiddleware(server)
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
    console.log(`Fastify wrapper running on port ${port}`);
    console.log(`GraphQL API running on port ${port} at /graphql`);
  });
};

startServer().catch((err) => console.error(err));

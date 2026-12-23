import { databaseContext, verifyDatabaseRoles } from './shared/database';
import authRoutes from './shared/auth/authRoutes';
import { authenticate, requiredRoles } from './shared/auth/session';
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express5';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { graphqlUploadExpress } from 'graphql-upload-minimal';
import { typeDefs } from './typeDefs';
import { resolvers } from './resolvers';
import { apiLimiter } from './shared/middleware/rateLimiter';
import { usageMetering } from './shared/middleware/usageMetering';
import { auditMiddleware } from './shared/middleware/auditMiddleware';
import auditLogRoutes from './shared/auditLogRoutes';
import {
  bookingRestRoutes,
  surveyRestRoutes,
  inventoryRestRoutes,
  marketingRestRoutes,
} from './shared/restParityRoutes';
// Domain imports
import { startNotificationCron } from './domains/comms/NotificationCron';
import { startHealthScoreCron } from './domains/crm/HealthScoreCron';
import { startJobGenerationCron } from './domains/dispatch/JobGenerationCron';
import { startPreVisitNotificationCron } from './domains/comms/PreVisitNotificationCron';
import { startFollowUpCron } from './domains/sales/FollowUpCron';
import { startInventoryCron } from './domains/dispatch/InventoryCron';

import twilioRoutes from './domains/comms/twilioRoutes';
import unsubscribeRoutes from './domains/comms/unsubscribeRoutes';
import canvassRoutes from './domains/sales/canvassRoutes';
import agreementRoutes from './domains/sales/agreementRoutes';
import contractRoutes from './domains/crm/contractRoutes';
import customerRoutes from './domains/crm/customerRoutes';
import callbackRoutes from './domains/crm/callbackRoutes';
import inspectionRoutes from './domains/crm/inspectionRoutes';
import deviceRoutes from './domains/crm/deviceRoutes';
import recurringRoutes from './domains/crm/recurringRoutes';
import profitabilityRoutes from './domains/crm/profitabilityRoutes';
import commercialRoutes from './domains/crm/commercialRoutes';
import catalogRoutes from './domains/crm/catalogRoutes';
import playbookRoutes from './domains/crm/playbookRoutes';
import safetyRoutes from './domains/crm/safetyRoutes';
import inventoryScanRoutes from './domains/crm/inventoryScanRoutes';
import pricingRoutes from './domains/crm/pricingRoutes';
import { fleetRoutes, triageRoutes, voipRoutes, offlineSyncRoutes } from './domains/crm/phase9Routes';
import visitCalendarRoutes from './domains/crm/visitCalendarRoutes';
import financeRoutes from './domains/billing/financeRoutes';
import webhookRoutes from './domains/billing/webhookRoutes';
import { startAutoChargeCron } from './domains/billing/autoCharge';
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

export const startServer = async (options: { listen?: boolean } = { listen: true }) => {
  await verifyDatabaseRoles();
  const expressApp = express();
  expressApp.set('json replacer', (key: string, value: unknown) => ['password_hash','passwordHash'].includes(key) ? undefined : value);
  expressApp.use((req, res, next) => databaseContext.run({ jwt: req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined }, next));
  const app = expressApp; // temp alias for routes
  const port = process.env.PORT || 8000;

  const server = new ApolloServer({
    typeDefs,
    resolvers,
    plugins: [ApolloServerPluginLandingPageLocalDefault()],
  });

  await server.start();

  app.use(cors({exposedHeaders:['X-Page-Limit','X-Has-More','X-Next-Cursor']}));
  app.use(['/api/v1/catalog','/api/v1/safety','/graphql'], express.json({ limit: '3000kb' }));
  // body-parser 2 reads the stream again if an earlier parser already consumed it.
  const defaultJson = express.json({ limit: '1500kb' });
  app.use((req, res, next) => (req.body === undefined ? defaultJson(req, res, next) : next()));
  app.use(express.urlencoded({ extended: true }));
  // Express 5 leaves req.body undefined when a request has no body. Handlers
  // destructure it, so keep Express 4's empty object and its validation errors.
  app.use((req, _res, next) => { req.body ??= {}; next(); });
  
  app.set('trust proxy', 1);
  app.use('/api/v1/auth', authRoutes);
  app.use(async (req, res, next) => {
    if (
      req.method === 'OPTIONS' ||
      req.path === '/health' ||
      req.path === '/api/v1/health' ||
      req.path.startsWith('/api/twilio') ||
      req.path.startsWith('/api/webhooks/twilio') ||
      req.path.replace(/\/$/, '') === '/api/v1/public/unsubscribe' ||
      req.path.startsWith('/api/webhooks/stripe') ||
      req.path.startsWith('/api/v1/webhooks/stripe')
    ) return next();
    try {
      const actor = await authenticate(req.headers.authorization);
      (req as any).user = actor;
      const roles = requiredRoles(req.path);
      if (roles && !roles.includes(actor.role)) return res.status(403).json({ error: 'Insufficient permissions' });
      next();
    } catch (error: any) { res.status(error.status || 503).json({ error: error.status ? error.message : 'Authentication unavailable' }); }
  });

  app.use('/api', apiLimiter, usageMetering, auditMiddleware);
  app.use('/graphql', apiLimiter, usageMetering, auditMiddleware);

  // REST routes (legacy /api/* + canonical /api/v1/* parity aliases)
  app.use('/api/canvass', canvassRoutes);
  app.use('/api/v1/sales', canvassRoutes);
  app.use('/api/contracts', contractRoutes);
  app.use('/api/v1/contracts', contractRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/v1/customers', customerRoutes);
  app.use('/api/v1/callbacks', callbackRoutes);
  app.use('/api/v1/inspections', inspectionRoutes);
  app.use('/api/v1/devices', deviceRoutes);
  app.use('/api/v1/recurring', recurringRoutes);
  app.use('/api/v1/profitability', profitabilityRoutes);
  app.use('/api/v1/commercial', commercialRoutes);
  app.use('/api/v1/catalog', catalogRoutes);
  app.use('/api/v1/playbooks', playbookRoutes);
  app.use('/api/v1/safety', safetyRoutes);
  app.use('/api/v1/inventory-scan', inventoryScanRoutes);
  app.use('/api/v1/pricing', pricingRoutes);
  app.use('/api/v1/fleet', fleetRoutes);
  app.use('/api/v1/triage', triageRoutes);
  app.use('/api/v1/voip', voipRoutes);
  app.use('/api/v1/offline-sync', offlineSyncRoutes);
  app.use('/api/v1/visit-calendar', visitCalendarRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/v1/finance', financeRoutes);
  app.use('/api/hr', hrRoutes);
  app.use('/api/v1/hr', hrRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/v1/jobs', jobRoutes);
  app.use('/api/routing', routingRoutes);
  app.use('/api/v1/routing', routingRoutes);
  app.use('/api/technicians', technicianRoutes);
  app.use('/api/v1/technicians', technicianRoutes);
  app.use('/api/twilio', twilioRoutes);
  app.use('/api/webhooks/twilio', twilioRoutes);
  app.use('/api/v1/public/unsubscribe', unsubscribeRoutes);
  app.use('/api/webhooks', webhookRoutes);
  app.use('/api/v1/webhooks', webhookRoutes);
  app.use('/api/agreements', agreementRoutes);
  app.use('/api/v1/agreements', agreementRoutes);
  app.use('/api/v1/dispatch', dispatchRoutes);
  app.use('/api/v1/properties', propertyRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/audit-logs', auditLogRoutes);
  app.use('/api/v1/booking', bookingRestRoutes);
  app.use('/api/v1/surveys', surveyRestRoutes);
  app.use('/api/v1/inventory', inventoryRestRoutes);
  app.use('/api/v1/marketing', marketingRestRoutes);

  // Stored files require a scoped document lookup; never expose the upload directory.
  app.use('/uploads', (req, res) => res.status(404).json({ error: 'Not found' }));
  
  app.use(
    '/graphql',
    graphqlUploadExpress({ maxFileSize: 10000000, maxFiles: 10 }),
    expressMiddleware(server, { context: async ({ req }) => ({ authorization: req.headers.authorization, actor: (req as any).user }) })
  );

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    eventBus.addClient(res, (req as any).user.tenantId);
    const expiry = setInterval(() => { void authenticate(req.headers.authorization).catch(() => res.end()); }, 60000);
    expiry.unref();

    req.on('close', () => {
      clearInterval(expiry);
      eventBus.removeClient(res);
    });
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'graphql-api' });
  });

  const fastify = fastifyLib({ logger: true });
  await fastify.register(fastifyExpress);
  fastify.use(expressApp);

  if (options.listen !== false) {
    await fastify.listen({ port: Number(port), host: '0.0.0.0' });
  } else {
    await fastify.ready();
  }
  if (process.env.ENABLE_BACKGROUND_JOBS !== 'false') {
    startNotificationCron();
    startHealthScoreCron();
    startJobGenerationCron();
    startPreVisitNotificationCron();
    startAutoChargeCron();
    startFollowUpCron();
    startInventoryCron();
  }

  return { app: expressApp, fastify, server };
};

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Error starting server:', err);
    process.exit(1);
  });
}

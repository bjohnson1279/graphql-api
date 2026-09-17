import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { graphqlUploadExpress } from 'graphql-upload-minimal';
import { typeDefs } from './typeDefs';
import { resolvers } from './resolvers';
import webhookRoutes from './routes/webhookRoutes';
import onboardingRoutes from './routes/onboardingRoutes';
import { initCronJobs } from './cron/notificationCron';

dotenv.config();

const startServer = async () => {
  const app = express();
  const port = process.env.PORT || 8000;

  // Initialize cron jobs
  initCronJobs();

  const server = new ApolloServer({
    typeDefs,
    resolvers,
  });

  await server.start();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  
  // REST routes
  app.use('/api/webhooks', webhookRoutes);
  app.use('/api/onboarding', onboardingRoutes);

  app.use(
    '/graphql',
    graphqlUploadExpress({ maxFileSize: 10000000, maxFiles: 10 }),
    expressMiddleware(server)
  );

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'graphql-api' });
  });

  app.listen(port, () => {
    console.log(`GraphQL API running on port ${port} at /graphql`);
  });
};

startServer().catch((err) => console.error(err));

import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { typeDefs } from './typeDefs';
import { resolvers } from './resolvers';

dotenv.config();

const startServer = async () => {
  const app = express();
  const port = process.env.PORT || 8000;

  const server = new ApolloServer({
    typeDefs,
    resolvers,
  });

  await server.start();

  app.use(cors());
  app.use(express.json());
  
  app.use('/graphql', expressMiddleware(server));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'graphql-api' });
  });

  app.listen(port, () => {
    console.log(`GraphQL API running on port ${port} at /graphql`);
  });
};

startServer().catch((err) => console.error(err));

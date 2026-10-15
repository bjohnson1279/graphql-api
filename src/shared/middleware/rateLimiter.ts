import rateLimit from 'express-rate-limit';
import { rateLimitKey } from './rateLimitKey';
import RedisStore from 'rate-limit-redis';
import Redis from 'ioredis';

const redisHost = process.env.REDIS_HOST || 'localhost';
const redisPort = process.env.REDIS_PORT ? parseInt(process.env.REDIS_PORT) : 6379;
const redisPassword = process.env.REDIS_PASSWORD || 'redis_password';

export const redisClient = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL)
  : new Redis({ host: redisHost, port: redisPort, password: redisPassword });


// 100 requests per 15 minutes per user/tenant
export const apiLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args: string[]) => redisClient.call(args[0], ...args.slice(1)) as any,
  }),
  windowMs: 15 * 60 * 1000, 
  max: 100, 
  standardHeaders: true, 
  legacyHeaders: false, 
  keyGenerator: rateLimitKey,
  handler: (req, res, next, options) => {
    res.status(429).json({
      error: 'Too Many Requests',
      message: 'You have exceeded your API rate limit. Please try again later.'
    });
  }
});

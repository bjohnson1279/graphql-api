"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.apiLimiter = exports.redisClient = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const rate_limit_redis_1 = __importDefault(require("rate-limit-redis"));
const ioredis_1 = __importDefault(require("ioredis"));
const redisHost = process.env.REDIS_HOST || 'localhost';
const redisPort = process.env.REDIS_PORT ? parseInt(process.env.REDIS_PORT) : 6379;
const redisPassword = process.env.REDIS_PASSWORD || 'redis_password';
exports.redisClient = new ioredis_1.default({
    host: redisHost,
    port: redisPort,
    password: redisPassword
});
// 100 requests per 15 minutes per user/tenant
exports.apiLimiter = (0, express_rate_limit_1.default)({
    store: new rate_limit_redis_1.default({
        sendCommand: (...args) => exports.redisClient.call(args[0], ...args.slice(1)),
    }),
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        // Rate limit per tenant + user, fallback to IP
        if (req.user?.tenantId && req.user?.id) {
            return `${req.user.tenantId}:${req.user.id}`;
        }
        return req.ip || 'unknown-ip';
    },
    handler: (req, res, next, options) => {
        res.status(429).json({
            error: 'Too Many Requests',
            message: 'You have exceeded your API rate limit. Please try again later.'
        });
    }
});

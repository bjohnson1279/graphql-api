FROM node:25-alpine AS base

RUN apk add --no-cache openssl

WORKDIR /app

# Install dependencies first for layer caching
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm NODE_OPTIONS=--dns-result-order=ipv4first npm ci --no-audit --no-fund --fetch-retries=3 --fetch-retry-mintimeout=10000 --fetch-retry-maxtimeout=30000 --fetch-timeout=60000 && test -x node_modules/.bin/prisma && test -x node_modules/.bin/tsc

# Copy Prisma schema and generate client
COPY prisma ./prisma/
COPY prisma.config.ts ./
RUN NODE_OPTIONS=--dns-result-order=ipv4first ./node_modules/.bin/prisma generate

# Copy source code
COPY . .

# Build TypeScript
RUN NODE_OPTIONS=--max-old-space-size=1024 npm run build

# Target: AWS Lambda Container Image (build with: docker build --target lambda .)
FROM base AS lambda
RUN apk add --no-cache python3 make g++ cmake autoconf automake libtool
RUN npm install --no-save aws-lambda-ric
ENV RUNTIME_MODE=lambda
ENV ENABLE_BACKGROUND_JOBS=false
ENTRYPOINT ["npx", "aws-lambda-ric"]
CMD ["dist/lambda.handler"]

# Default target (last stage): Single-server / Docker container mode
FROM base AS server
ENV RUNTIME_MODE=server
EXPOSE 8000
CMD ["npm", "start"]

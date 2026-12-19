FROM node:24-alpine

RUN apk add --no-cache openssl

WORKDIR /app

# Install dependencies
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

EXPOSE 8000

CMD ["npm", "start"]

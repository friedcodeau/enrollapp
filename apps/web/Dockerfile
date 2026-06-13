FROM node:20-slim

WORKDIR /app

# Copy monorepo configurations
COPY package*.json ./
COPY turbo.json ./
COPY tsconfig.json ./
COPY packages/tsconfig ./packages/tsconfig

# Copy all package files for proper npm workspaces installation
COPY packages/shared/package*.json ./packages/shared/
COPY packages/database/package*.json ./packages/database/
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/

# Run install with full monorepo context
RUN npm install

# Copy source
COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev", "--workspace=@enroll/web"]

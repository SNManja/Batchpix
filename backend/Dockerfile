# syntax=docker/dockerfile:1

FROM node:20-alpine AS base
WORKDIR /app
COPY backend/package*.json backend/LICENSE ./
COPY packages/pixel-creatures/src /packages/pixel-creatures/src

# -------- DEV --------
FROM base AS dev
RUN npm ci
COPY backend/ .
RUN mkdir -p /app/dist
ENV NODE_ENV=development
EXPOSE 5500
CMD ["./node_modules/.bin/nodemon", "src/server.js"]

# -------- PROD --------
FROM base AS prod
RUN npm ci --omit=dev
COPY backend/src ./src
COPY backend/dist ./dist
COPY backend/knexfile.js ./knexfile.js
ENV NODE_ENV=production
EXPOSE 5500
CMD ["npm", "run", "prod"]

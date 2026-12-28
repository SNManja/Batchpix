# syntax=docker/dockerfile:1

FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json LICENSE ./

# -------- DEV --------
FROM base AS dev
RUN npm ci
COPY . .
RUN mkdir -p /app/dist
ENV NODE_ENV=development
EXPOSE 5500
CMD ["./node_modules/.bin/nodemon", "src/server.js"]

# -------- PROD --------
FROM base AS prod
RUN npm ci --omit=dev
COPY src ./src
COPY dist ./dist
COPY knexfile.js ./knexfile.js
ENV NODE_ENV=production
EXPOSE 5500
CMD ["npm", "run", "prod"]

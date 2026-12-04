# Image commune aux microservices : docker build --build-arg SERVICE=annonces .
FROM node:24-alpine AS dependances
ARG SERVICE
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/commun/package.json packages/commun/
COPY services/annonces/package.json services/annonces/
COPY services/notifications/package.json services/notifications/
RUN npm ci --omit=dev --workspace=@epouvante/commun --workspace=@epouvante/${SERVICE}

FROM node:24-alpine
ARG SERVICE
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependances /app ./
COPY packages/commun/src packages/commun/src
COPY services/${SERVICE}/src services/${SERVICE}/src
COPY services/${SERVICE}/migrations services/${SERVICE}/migrations
WORKDIR /app/services/${SERVICE}
USER node
CMD ["node", "src/index.ts"]

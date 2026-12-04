# Image commune aux microservices : docker build --build-arg SERVICE=annonces .
FROM node:24-alpine AS dependances
ARG SERVICE
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/commun/package.json packages/commun/
COPY services/annonces/package.json services/annonces/
COPY services/notifications/package.json services/notifications/
# tar et node-pre-gyp ne servent qu'à installer le client Kafka. Ils sont retirés, car tar a des
# vulnérabilités connues dont la correction (tar 8) est incompatible avec node-pre-gyp.
RUN npm ci --omit=dev --workspace=@epouvante/commun --workspace=@epouvante/${SERVICE} \
  && rm -rf node_modules/tar node_modules/@mapbox/node-pre-gyp node_modules/.bin/node-pre-gyp

FROM node:24-alpine
ARG SERVICE
# Applique les correctifs d'Alpine et retire npm, inutile à l'exécution : moins de vulnérabilités
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependances /app ./
COPY packages/commun/src packages/commun/src
COPY services/${SERVICE}/src services/${SERVICE}/src
COPY services/${SERVICE}/migrations services/${SERVICE}/migrations
WORKDIR /app/services/${SERVICE}
USER node
CMD ["node", "src/index.ts"]

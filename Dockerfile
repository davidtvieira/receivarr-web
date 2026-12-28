FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim

# ffmpeg and, with an Intel GPU, the driver: server deinterlacing of live channels.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && { [ "$(dpkg --print-architecture)" != amd64 ] || apt-get install -y --no-install-recommends intel-media-va-driver; } \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
COPY server ./server
COPY --from=build /app/dist ./dist

# The key for sign-ins, so an update doesn't sign everyone out, and recordings while they are converted.
ENV NODE_ENV=production DATA_DIR=/data
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=6s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/server.mjs"]

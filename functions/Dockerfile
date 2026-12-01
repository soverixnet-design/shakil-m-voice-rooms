FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=10000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY *.js supabase-schema.sql ./
COPY certs/supabase-root-2021.crt ./certs/
USER node
EXPOSE 10000
CMD ["node", "render-server.js"]

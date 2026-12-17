FROM node:20-alpine AS builder
WORKDIR /app

# Install dependencies cleanly
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source & pre-built index/eval data
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=7860

# node:20-alpine ships with non-root user `node` (UID 1000), matching Hugging Face Spaces
RUN chown node:node /app
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/next.config.ts ./next.config.ts
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/data/index.json ./data/index.json
COPY --from=builder --chown=node:node /app/data/eval_report.json ./data/eval_report.json

USER node
EXPOSE 7860

CMD ["./node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "7860"]

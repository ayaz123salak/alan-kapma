FROM node:26-alpine
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY server ./server
COPY shared ./shared
COPY public ./public

ENV PORT=4173
ENV HOST=0.0.0.0
EXPOSE 4173
VOLUME ["/app/data"]
CMD ["node", "server/index.js"]

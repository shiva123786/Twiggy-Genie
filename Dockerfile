FROM node:22-slim
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV PORT=3000 DB_FILE=/var/data/twiggy.db
VOLUME /var/data
EXPOSE 3000
CMD ["node", "src/server.js"]

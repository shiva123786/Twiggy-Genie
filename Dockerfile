FROM node:22-slim
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
<<<<<<< HEAD
ENV PORT=3000 DB_FILE=/var/data/twiggy.db
VOLUME /var/data
=======
ENV PORT=3000 DB_FILE=/data/twiggy.db
VOLUME /data
>>>>>>> e7df5c68af53c9e8405e0a98681f769b30d5f7fd
EXPOSE 3000
CMD ["node", "src/server.js"]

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
>>>>>>> 2bada81 (first commit)
EXPOSE 3000
CMD ["node", "src/server.js"]

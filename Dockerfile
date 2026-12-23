FROM node:24-alpine
WORKDIR /app
COPY package.json server.mjs game.html ./
COPY lib ./lib
COPY drizzle ./drizzle
COPY public ./public
ENV NODE_ENV=production
CMD ["node","server.mjs"]

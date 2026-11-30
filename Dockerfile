FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production PORT=8787 LABPASS_HOST=0.0.0.0 LABPASS_DATA_DIR=/app/storage/data
EXPOSE 8787
CMD ["node","server.js"]

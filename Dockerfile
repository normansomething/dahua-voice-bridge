FROM node:20-slim

RUN rm -f /usr/local/bin/cloudflared && \
    apt-get update && apt-get install -y ffmpeg curl ca-certificates && \
    curl -fsSL https://github.com -o /usr/local/bin/cloudflared && \
    chmod +x /usr/local/bin/cloudflared && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 8080
CMD ["node", "bridge.js"]

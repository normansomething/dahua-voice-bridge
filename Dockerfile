FROM node:20-slim

RUN apt-get update && apt-get install -y ffmpeg curl && \
    curl -L https://github.com -o /usr/local/bin/cloudflared && \
    chmod +x /usr/local/bin/cloudflared && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 8080

CMD ["sh", "-c", "cloudflared access tcp --hostname https://normanszobotka.com --url localhost:8554 & sleep 3 && node bridge.js"]

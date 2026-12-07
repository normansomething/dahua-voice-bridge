FROM node:20-slim

RUN apt-get update && apt-get install -y ffmpeg curl ca-certificates && \
    curl -fL https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb -o /tmp/cloudflared.deb && \
    dpkg -i /tmp/cloudflared.deb && \
    rm -f /tmp/cloudflared.deb && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 8080

CMD ["sh", "-c", "cloudflared access tcp --hostname https://normanszobotka.com --url localhost:8554 & sleep 3 && node bridge.js"]

FROM node:20-slim

RUN rm -f /usr/local/bin/cloudflared && \
    apt-get update && apt-get install -y ffmpeg curl ca-certificates && \
    curl -fL https://github.com -o /tmp/cloudflared.deb && \
    dpkg -i /tmp/cloudflared.deb && \
    rm -f /tmp/cloudflared.deb && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 8080

CMD ["sh", "-c", "/usr/bin/cloudflared access tcp --hostname https://normanszobotka.com --url localhost:8554 & sleep 3 && node bridge.js"]

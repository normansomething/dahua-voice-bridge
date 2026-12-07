FROM node:20-slim

RUN rm -f /usr/local/bin/cloudflared && \
    apt-get update && apt-get install -y ffmpeg curl gnupg && \
    mkdir -p --mode=0755 /usr/share/keyrings && \
    curl -fsSL https://cloudflare.com | tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null && \
    echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://cloudflare.com any main' | tee /etc/apt/sources.list.d/cloudflared.list && \
    apt-get update && apt-get install -y cloudflared && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 8080
CMD ["node", "bridge.js"]

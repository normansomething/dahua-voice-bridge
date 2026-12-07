import { spawn } from 'child_process';
import WebSocket, { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 8080;
const DAHUA_RTSP = process.env.DAHUA_RTSP;

const wss = new WebSocketServer({ port: PORT });
console.log(`Audio bridge listening on port ${PORT}`);

// 1. Start Cloudflare TCP tunnel proxy inside Node so it stays alive & logs errors
const cf = spawn('/usr/bin/cloudflared', [
  'access', 'tcp',
  '--hostname', 'https://normanszobotka.com',
  '--url', '127.0.0.1:8554'
]);

cf.stdout.on('data', (d) => console.log('Cloudflared:', d.toString()));
cf.stderr.on('data', (d) => console.error('Cloudflared:', d.toString()));
cf.on('close', (code) => console.log('Cloudflared exited with code', code));

// 2. Capture 16kHz mono PCM audio from Dahua RTSP via FFmpeg
function startFfmpeg() {
  const ffmpeg = spawn('ffmpeg', [
    '-rtsp_transport', 'tcp',
    '-i', DAHUA_RTSP,
    '-vn',
    '-acodec', 'pcm_s16le',
    '-ar', '16000',
    '-ac', '1',
    '-f', 's16le',
    'pipe:1'
  ]);

  ffmpeg.stdout.on('data', (chunk) => {
    const base64Audio = chunk.toString('base64');
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: 'cctv_audio', audio: base64Audio }));
      }
    });
  });

  ffmpeg.stderr.on('data', (err) => {
    console.error('FFmpeg:', err.toString());
  });

  ffmpeg.on('close', () => {
    console.log('FFmpeg disconnected, restarting in 5s...');
    setTimeout(startFfmpeg, 5000);
  });
}

// Wait 4 seconds for cloudflared tunnel to open port 8554 before starting FFmpeg
setTimeout(startFfmpeg, 4000);

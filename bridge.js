import { spawn } from 'child_process';
import WebSocket, { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 8080;
const DAHUA_RTSP = process.env.DAHUA_RTSP;

const wss = new WebSocketServer({ port: PORT });
console.log(`Audio bridge listening on port ${PORT}`);

const cf = spawn('cloudflared', [
  'access', 'tcp',
  '--hostname', 'https://normanszobotka.com',
  '--url', '127.0.0.1:8554'
]);

cf.stdout.on('data', (d) => console.log('Cloudflared:', d.toString()));
cf.stderr.on('data', (d) => console.error('Cloudflared:', d.toString()));
cf.on('error', (err) => console.error('Cloudflared failed to start:', err.message));
cf.on('close', (code) => console.error('Cloudflared exited with code:', code));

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

setTimeout(startFfmpeg, 4000);

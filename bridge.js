import { spawn } from 'child_process';
import WebSocket, { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 8080;
const DAHUA_RTSP = process.env.DAHUA_RTSP;

const wss = new WebSocketServer({ port: PORT });
let cfStatus = 'Starting cloudflared...';

const cf = spawn('cloudflared', [
  'access', 'tcp',
  '--hostname', 'https://normanszobotka.com',
  '--url', '127.0.0.1:8554'
]);

cf.stdout.on('data', (d) => { cfStatus = `OUT: ${d.toString().trim()}`; });
cf.stderr.on('data', (d) => { cfStatus = `ERR: ${d.toString().trim()}`; });
cf.on('error', (err) => { cfStatus = `SPAWN_ERR: ${err.message}`; });
cf.on('close', (code) => { cfStatus = `EXITED_CODE: ${code}`; });

function startFfmpeg() {
  console.log('Tunnel status:', cfStatus);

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
    const line = err.toString();
    if (line.includes('Error') || line.includes('refused') || line.includes('Stream #') || line.includes('401')) {
      console.error('FFmpeg:', line.trim());
    }
  });

  ffmpeg.on('close', () => {
    console.log('FFmpeg disconnected, retrying in 5s...');
    setTimeout(startFfmpeg, 5000);
  });
}

setTimeout(startFfmpeg, 4000);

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

function broadcast(payload) {
  const message = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// 1. Audio Stream (16kHz mono PCM)
function startAudioStream() {
  console.log('Tunnel status:', cfStatus);

  const ffmpegAudio = spawn('ffmpeg', [
    '-rtsp_transport', 'tcp',
    '-i', DAHUA_RTSP,
    '-vn',
    '-acodec', 'pcm_s16le',
    '-ar', '16000',
    '-ac', '1',
    '-f', 's16le',
    'pipe:1'
  ]);

  ffmpegAudio.stdout.on('data', (chunk) => {
    broadcast({ type: 'cctv_audio', audio: chunk.toString('base64') });
  });

  ffmpegAudio.stderr.on('data', (err) => {
    const line = err.toString();
    if (line.includes('Error') || line.includes('refused') || line.includes('Stream #') || line.includes('401')) {
      console.error('FFmpeg Audio:', line.trim());
    }
  });

  ffmpegAudio.on('close', () => {
    console.log('Audio stream disconnected, retrying in 5s...');
    setTimeout(startAudioStream, 5000);
  });
}

// 2. Snapshots (every 3s) + Motion Detection (via FFmpeg scene-change filter)
function startVideoMonitor() {
  // Pulls 1 frame every 3 seconds as MJPEG stream
  const ffmpegSnap = spawn('ffmpeg', [
    '-rtsp_transport', 'tcp',
    '-i', DAHUA_RTSP,
    '-an',
    '-vf', 'fps=1/3,scale=640:-1',
    '-q:v', '5',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    'pipe:1'
  ]);

  let jpegBuffer = Buffer.alloc(0);
  const SOI = Buffer.from([0xff, 0xd8]); // JPEG Start of Image
  const EOI = Buffer.from([0xff, 0xd9]); // JPEG End of Image

  ffmpegSnap.stdout.on('data', (chunk) => {
    jpegBuffer = Buffer.concat([jpegBuffer, chunk]);
    let start = jpegBuffer.indexOf(SOI);
    let end = jpegBuffer.indexOf(EOI, start + 2);

    while (start !== -1 && end !== -1) {
      const frame = jpegBuffer.subarray(start, end + 2);
      broadcast({
        type: 'cctv_snapshot',
        image: frame.toString('base64'),
        timestamp: new Date().toISOString()
      });
      jpegBuffer = jpegBuffer.subarray(end + 2);
      start = jpegBuffer.indexOf(SOI);
      end = jpegBuffer.indexOf(EOI, start + 2);
    }
  });

  ffmpegSnap.on('close', () => {
    setTimeout(startVideoMonitor, 5000);
  });

  // Motion detector: triggers whenever >12% of the frame changes
  const ffmpegMotion = spawn('ffmpeg', [
    '-rtsp_transport', 'tcp',
    '-i', DAHUA_RTSP,
    '-an',
    '-vf', "fps=2,scale=320:-1,select='gt(scene,0.12)',showinfo",
    '-f', 'null',
    '-'
  ]);

  let lastMotionTime = 0;
  ffmpegMotion.stderr.on('data', (data) => {
    const text = data.toString();
    if (text.includes('Parsed_showinfo') && text.includes('pts_time:')) {
      const now = Date.now();
      // Cooldown of 5 seconds so motion events don't spam
      if (now - lastMotionTime > 5000) {
        lastMotionTime = now;
        console.log('Motion detected!');
        broadcast({
          type: 'cctv_motion',
          message: 'Motion detected on camera',
          timestamp: new Date().toISOString()
        });
      }
    }
  });

  ffmpegMotion.on('close', () => {
    setTimeout(() => {}, 5000);
  });
}

setTimeout(() => {
  startAudioStream();
  startVideoMonitor();
}, 4000);

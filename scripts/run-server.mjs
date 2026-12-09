import { spawn } from 'child_process';
import path from 'path';

const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');

function startServer() {
  console.log('[GoRoBo Server] Starting Next.js (Webpack) on port 3000...');
  const child = spawn(process.execPath, [nextBin, 'dev', '--webpack', '--port', '3000'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: '3000',
    }
  });

  child.on('exit', (code, signal) => {
    console.log(`[GoRoBo Server] Next.js exited with code ${code}, restarting in 2s...`);
    setTimeout(startServer, 2000);
  });
}

startServer();

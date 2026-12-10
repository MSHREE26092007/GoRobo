import { spawn } from 'child_process';
import path from 'path';

const appDir = path.join(process.cwd(), 'gorobo-app');
const viteBin = path.join(appDir, 'node_modules', 'vite', 'bin', 'vite.js');

function startApp() {
  console.log('[GoRoBo Mobile App] Starting Vite on port 3001 (host 0.0.0.0)...');
  const child = spawn(process.execPath, [viteBin, '--port', '3001', '--host'], {
    cwd: appDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: '3001',
    }
  });

  child.on('exit', (code, signal) => {
    console.log(`[GoRoBo Mobile App] Vite exited with code ${code}, restarting in 2s...`);
    setTimeout(startApp, 2000);
  });
}

startApp();


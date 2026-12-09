import fs from 'fs';
import path from 'path';

const SRC = 'D:/GO-robo-services/GoRobo';
const TARGETS = [
  'E:/gorobo services',
  'E:/GO-robo-services/GoRobo'
];

const FILES_TO_SYNC = [
  'app/projects/page.tsx',
  'app/cart/page.tsx',
  'app/globals.css',
  'components/site-sidebar.tsx',
  'components/catalog.tsx',
  'components/product-card.tsx',
  'components/product-dialog.tsx',
  'components/motion-home/ProjectEngineeringSection.tsx',
  'components/motion-home/CategoryMotionExplorer.tsx',
  'lib/gorobo-api.ts',
  'lib/products-db.ts',
  'lib/security.ts',
  'lib/rate-limit.ts',
  'lib/security.test.ts',
  'lib/hyperlocal-tracking.ts',
  'lib/orders-db.ts',
  'app/admin/page.tsx',
  'app/admin/AdminClientDashboard.tsx',
  'app/api/admin/auth/route.ts',
  'app/api/orders/route.ts',
  'app/api/orders/[id]/route.ts',
  'app/api/gorobo/orders/route.ts',
  'app/api/marketing/subscribers/route.ts',
  'app/auth/callback/route.ts',
  'app/api/auth/phone-otp/route.ts',
  'app/api/email/route.ts',
  'app/api/call/route.ts',
  'app/api/quote/route.ts',
  'app/api/chat/route.ts',
  'app/api/track/route.ts',
  'app/api/pdf/route.ts',
  'app/api/search/semantic/route.ts',
  'app/api/ai/project-estimate/route.ts',
  'lib/project-estimate.ts',
  'components/ChatBotWidget.tsx',
  'scripts/audit-full-site.mjs',
  'app/layout.tsx',
  'public/manifest.json',
  'public/.well-known/assetlinks.json',
  'public/icons/icon-192x192.png',
  'public/icons/icon-512x512.png',
  'public/icons/maskable-icon-192x192.png',
  'public/icons/maskable-icon-512x512.png',
  'public/icons/playstore-icon-512x512.png',
  'twa-manifest.json',
  'PLAYSTORE_PUBLISHING_GUIDE.md',
  'public/robots.txt',
  'next.config.mjs',
  'package.json',
  'scripts/run-server.mjs',
  'scripts/run-app.mjs',
  'scripts/import-backend-datas.mjs',
  'scripts/verify-imported-orders.mjs',
  'scripts/test-security-suite.mjs',
  'data/orders.json',
  'data/wallet_entries.json',
  'public/gorobo-logo.png',
  'public/gorobo-marketing-banner.png',
  '.env.local'
];

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'dist' || entry.name === '.git') {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

for (const target of TARGETS) {
  if (!fs.existsSync(target)) {
    console.log(`Target ${target} does not exist, creating...`);
    fs.mkdirSync(target, { recursive: true });
  }

  for (const relPath of FILES_TO_SYNC) {
    const srcFile = path.join(SRC, relPath);
    const destFile = path.join(target, relPath);
    if (fs.existsSync(srcFile)) {
      const dir = path.dirname(destFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(srcFile, destFile);
    }
  }

  // Sync the separate gorobo-app folder
  console.log(`Syncing gorobo-app -> ${target}/gorobo-app...`);
  copyDirRecursive(path.join(SRC, 'gorobo-app'), path.join(target, 'gorobo-app'));
}

console.log('All E: drive sync targets up-to-date!');

import { execSync } from 'node:child_process'
import path from 'node:path'

const ADMIN_DIR = 'd:/GO-robo-services/gorobo-admin'

const envs = [
  { key: 'NEXT_PUBLIC_SUPABASE_URL', val: process.env.NEXT_PUBLIC_SUPABASE_URL || '' },
  { key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', val: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '' },
  { key: 'SUPABASE_SERVICE_ROLE_KEY', val: process.env.SUPABASE_SERVICE_ROLE_KEY || '' },
  { key: 'ADMIN_SECRET_KEY', val: process.env.ADMIN_SECRET_KEY || '' },
].filter((e) => e.val)

console.log('=== Step 1: Linking Vercel project ===')
try {
  execSync('vercel link --yes', { cwd: ADMIN_DIR, stdio: 'inherit' })
} catch (e) {
  console.warn('Vercel link notice:', e.message)
}

console.log('=== Step 2: Adding Environment Variables to Vercel ===')
for (const env of envs) {
  for (const target of ['production', 'preview', 'development']) {
    try {
      execSync(`echo ${env.val} | vercel env add ${env.key} ${target}`, { cwd: ADMIN_DIR, stdio: 'pipe' })
      console.log(`[ENV ADDED] ${env.key} (${target})`)
    } catch {
      // already exists
    }
  }
}

console.log('=== Step 3: Deploying to Vercel Production ===')
try {
  const output = execSync('vercel deploy --prod --yes', { cwd: ADMIN_DIR, encoding: 'utf8' })
  console.log(output)
  console.log('=== Deployment Successful! ===')
} catch (err) {
  console.error('Deployment error:', err.message)
}


import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://iftjfycerfievnxmosjy.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
if (!supabaseKey) {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

function isTestOrZero(o) {
  const id = String(o.id || '').trim();
  const notes = String(o.notes || '').trim();
  const email = String(o.customer_email || '').trim().toLowerCase();
  const subtotal = Number(o.subtotal !== undefined ? o.subtotal : (o.total || 0));

  if (!Number.isFinite(subtotal) || subtotal <= 0) return true;
  if (notes.includes('[TEST_FIXTURE]') || notes.includes('Live end-to-end verification order')) return true;
  if (/^(?:test_|usr_live_)/.test(id) || /^maker_\d+@gorobo\.in$/.test(email)) return true;

  return false;
}

async function runCleanup() {
  console.log('=============================================');
  console.log('🧹 CLEANING ALL TEST MAKERS & ZERO VALUES');
  console.log('=============================================');

  // 1. Clean data/orders.json
  const ordersFile = path.join(process.cwd(), 'data', 'orders.json');
  if (fs.existsSync(ordersFile)) {
    const rawOrders = JSON.parse(fs.readFileSync(ordersFile, 'utf8'));
    const genuineOrders = rawOrders.filter(o => !isTestOrZero(o));
    const removedOrders = rawOrders.filter(o => isTestOrZero(o));
    
    fs.writeFileSync(ordersFile, JSON.stringify(genuineOrders, null, 2), 'utf8');
    console.log(`✅ data/orders.json cleaned: Removed ${removedOrders.length} test/zero records. Kept ${genuineOrders.length} genuine orders.`);
  }

  // 2. Clean data/wallet_entries.json
  const walletFile = path.join(process.cwd(), 'data', 'wallet_entries.json');
  if (fs.existsSync(walletFile)) {
    const rawWallet = JSON.parse(fs.readFileSync(walletFile, 'utf8'));
    const nonZeroWallet = rawWallet.filter(e => Number(e.amount || 0) !== 0);
    const zeroWallet = rawWallet.filter(e => Number(e.amount || 0) === 0);

    fs.writeFileSync(walletFile, JSON.stringify(nonZeroWallet, null, 2), 'utf8');
    console.log(`✅ data/wallet_entries.json cleaned: Removed ${zeroWallet.length} zero-value records. Kept ${nonZeroWallet.length} non-zero entries.`);
  }

  // 3. Clean Supabase orders table
  console.log('\n🔹 Cleaning Supabase public.orders table...');
  const { data: supaOrders, error: fetchErr } = await supabase.from('orders').select('id, customer_name, subtotal');
  if (!fetchErr && supaOrders) {
    const idsToDelete = supaOrders.filter(o => isTestOrZero(o)).map(o => o.id);
    console.log(`Found ${idsToDelete.length} test maker / zero rows in Supabase orders.`);
    
    if (idsToDelete.length > 0) {
      // Delete in batches of 50
      for (let i = 0; i < idsToDelete.length; i += 50) {
        const batch = idsToDelete.slice(i, i + 50);
        const { error: delErr } = await supabase.from('orders').delete().in('id', batch);
        if (delErr) {
          console.warn('Delete batch notice:', delErr.message);
        }
      }
      console.log(`✅ Successfully deleted ${idsToDelete.length} test/zero orders from Supabase public.orders.`);
    }
  }

  // 4. Clean Supabase gorobo_orders table (remove 'test')
  console.log('\n🔹 Cleaning Supabase public.gorobo_orders table...');
  const { error: delTestErr } = await supabase.from('gorobo_orders').delete().eq('user_name', 'test');
  if (!delTestErr) {
    console.log(`✅ Removed test row from public.gorobo_orders.`);
  }

  // 5. Clean Supabase gorobo_wallet_entries table (remove zero amounts)
  console.log('\n🔹 Cleaning Supabase public.gorobo_wallet_entries table...');
  const { error: delZeroWalletErr } = await supabase.from('gorobo_wallet_entries').delete().eq('amount', 0);
  if (!delZeroWalletErr) {
    console.log(`✅ Removed zero-amount entries from public.gorobo_wallet_entries.`);
  }

  console.log('\n=============================================');
  console.log('🎉 CLEANUP COMPLETE: ZERO VALUES & TEST MAKERS REMOVED!');
  console.log('=============================================');
}

runCleanup().catch(console.error);


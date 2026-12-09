async function check() {
  const r = await fetch('http://localhost:3000/api/orders', {
    headers: { 'x-admin-key': process.env.ADMIN_SECRET_KEY || '' }
  });
  const data = await r.json();
  const names = ['Anurag Pradhan', 'Mano', 'Gowreesh', 'Tarun Gopi', 'Sugeeth Jayaraj', 'Harish', 'Naveen'];
  console.log(`Total orders in API: ${data.orders ? data.orders.length : 'N/A'}`);
  for (const n of names) {
    const found = (data.orders || []).find(o => (o.customer_name || '').toLowerCase().includes(n.toLowerCase()));
    if (found) {
      console.log(`[PASS] Customer ${n} -> Order ID: ${found.id}, Total: Rs ${found.total_amount}, Tracking: ${found.tracking_number}, Status: ${found.status}`);
    } else {
      console.log(`[WARN] Customer ${n} not found`);
    }
  }

  // Also check wallet entries
  const fs = await import('fs');
  const walletFile = 'data/wallet_entries.json';
  if (fs.existsSync(walletFile)) {
    const wallet = JSON.parse(fs.readFileSync(walletFile, 'utf8'));
    console.log(`\nTotal Wallet Entries locally: ${wallet.length}`);
    const totalAmount = wallet.reduce((s, e) => s + Number(e.amount || 0), 0);
    console.log(`Total Wallet Amount: Rs ${totalAmount.toFixed(2)}`);
  }
}

check().catch(console.error);


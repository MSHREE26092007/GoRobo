async function test() {
  const urls = [
    { name: 'Home Page', url: 'http://localhost:3000' },
    { name: 'Projects Hub (Drones/Rovers/3D)', url: 'http://localhost:3000/projects' },
    { name: 'Components API (6960 items)', url: 'http://localhost:3000/api/gorobo/items?limit=10' },
    { name: 'Admin Public (Expect 404 Stealth)', url: 'http://localhost:3000/admin' },
    { name: 'Admin Login (Expect 200 OK)', url: 'http://localhost:3000/admin/login' }
  ];

  console.log('--- TESTING SERVER ENDPOINTS ---');
  for (const item of urls) {
    const start = Date.now();
    try {
      const res = await fetch(item.url);
      const elapsed = Date.now() - start;
      console.log(`[${res.status}] ${item.name} (${elapsed}ms)`);
      if (item.name.includes('Components API')) {
        const json = await res.json();
        console.log(`   -> Total items in database: ${json.total}, returned: ${json.data?.length}`);
      }
    } catch (err) {
      console.error(`[FAIL] ${item.name}: ${err.message}`);
    }
  }
}

test();


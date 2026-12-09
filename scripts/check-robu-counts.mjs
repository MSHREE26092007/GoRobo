const categories = [
  { name: 'Development Boards', slug: 'microcontroller-development-board' },
  { name: 'Drone Parts', slug: 'drone-parts' },
  { name: 'Batteries & Power', slug: 'batteries' },
  { name: '3D Printers & Parts', slug: '3d-printer-parts' },
  { name: 'Sensors', slug: 'sensor-modules' },
  { name: 'Electronic Components', slug: 'electronic-components' },
  { name: 'Motors & Actuators', slug: 'dc-motors' },
  { name: 'Displays & Modules', slug: 'electronic-modules' },
  { name: 'IoT & Wireless', slug: 'iot-and-wireless' },
  { name: 'Tools & Mechanical', slug: 'mechanical-parts-and-tools' },
  { name: 'Robotics & DIY Kits', slug: 'learning-and-robotic-kits' },
  { name: 'EV & Power Parts', slug: 'ebike-parts' }
];

const query = `
  query CategoryProducts($slug: String!, $limit: Int, $page: Int) {
    visibleMenuCategories(
      parent: true
      limit: $limit
      slug: $slug
      page: $page
      sort: "latest"
      search: ""
    ) {
      status
      data {
        products {
          id
        }
        pagination {
          total
          current_page
          last_page
        }
      }
    }
  }
`;

async function checkCounts() {
  for (const cat of categories) {
    try {
      const res = await fetch("https://robu.in/api/proxy/graphql", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0",
        },
        body: JSON.stringify({
          query,
          variables: { slug: cat.slug, limit: 1, page: 1 },
        }),
      });
      const json = await res.json();
      const pagination = json.data?.visibleMenuCategories?.data?.[0]?.pagination;
      console.log(`${cat.name} (${cat.slug}): ${pagination?.total ?? 'N/A'} products`);
    } catch (e) {
      console.error(cat.slug, e.message);
    }
    // Respect rate limits
    await new Promise(r => setTimeout(r, 200));
  }
}

checkCounts();

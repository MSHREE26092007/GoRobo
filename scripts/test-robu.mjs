async function search() {
  const query = `
    query {
      productSearch(search: "1794182") {
        data {
          products {
            id
            name
            price
            sale_price
          }
        }
      }
    }
  `;
  const res = await fetch("https://robu.in/api/proxy/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
    body: JSON.stringify({ query }),
  });
  const json = await res.json();
  console.log("Search result:", json.data?.productSearch?.data?.products);
}
search();

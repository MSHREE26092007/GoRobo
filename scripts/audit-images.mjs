import fetch from "node-fetch";

async function checkCatalogImages() {
  const res = await fetch("http://localhost:3000/api/gorobo/items");
  const data = await res.json();
  const items = data.items;

  let s3Count = 0;
  let localCount = 0;
  let placeholderCount = 0;
  let emptyCount = 0;
  let otherCount = 0;

  for (const item of items) {
    if (!item.image) {
      emptyCount++;
    } else if (item.image.startsWith("/")) {
      localCount++;
    } else {
      let host = "";
      try {
        host = new URL(item.image).hostname.toLowerCase();
      } catch {
        host = "";
      }
      if (host === "s3.ap-south-1.amazonaws.com" || host.endsWith(".s3.ap-south-1.amazonaws.com")) {
        s3Count++;
      } else if (item.image.includes("placeholder")) {
        placeholderCount++;
      } else {
        otherCount++;
      }
    }
  }

  console.log(`Image breakdown for ${items.length} items:`);
  console.log(`- S3 AWS images:    ${s3Count}`);
  console.log(`- Local /images:    ${localCount}`);
  console.log(`- Placeholders:     ${placeholderCount}`);
  console.log(`- Empty/Missing:    ${emptyCount}`);
  console.log(`- Other URLs:       ${otherCount}`);
}

checkCatalogImages();


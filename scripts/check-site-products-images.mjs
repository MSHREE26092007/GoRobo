import fs from "fs";

const productsCode = fs.readFileSync("lib/products.ts", "utf8");
const matches = [...productsCode.matchAll(/image:\s*["']([^"']+)["']/g)].map(m => m[1]);

console.log(`Total images in lib/products.ts: ${matches.length}`);

let missing = 0;
let existing = 0;

matches.forEach(img => {
  const localPath = "public" + (img.startsWith("/") ? img : "/" + img);
  if (fs.existsSync(localPath)) {
    existing++;
  } else {
    missing++;
    if (missing <= 10) console.log("Missing image in lib/products.ts:", img);
  }
});

console.log(`Existing: ${existing}, Missing: ${missing}`);


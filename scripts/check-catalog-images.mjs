import fs from "fs";

const catalogCode = fs.readFileSync("gorobo-app/src/data/catalog.ts", "utf8");
const matches = [...catalogCode.matchAll(/image:\s*["']([^"']+)["']/g)].map(m => m[1]);

console.log("Images listed in catalog.ts:");
matches.forEach(img => {
  const localPath = "public" + (img.startsWith("/") ? img : "/" + img);
  const exists = fs.existsSync(localPath);
  console.log(exists ? "✅ EXISTS:" : "❌ MISSING:", img, "->", localPath);
});


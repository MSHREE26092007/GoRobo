import sharp from "sharp";
import fs from "fs";
import path from "path";

const SRC = "public/images/icons/logo.png";
const OUT_DIR = "public/icons";

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function generate() {
  console.log("Generating Google Play & PWA Icons from:", SRC);

  // 1. Standard 192x192
  await sharp(SRC)
    .resize(192, 192, { fit: "contain", background: { r: 10, g: 13, b: 20, alpha: 1 } })
    .png()
    .toFile(path.join(OUT_DIR, "icon-192x192.png"));
  console.log("✅ Created icon-192x192.png");

  // 2. Standard 512x512
  await sharp(SRC)
    .resize(512, 512, { fit: "contain", background: { r: 10, g: 13, b: 20, alpha: 1 } })
    .png()
    .toFile(path.join(OUT_DIR, "icon-512x512.png"));
  console.log("✅ Created icon-512x512.png");

  // 3. Maskable 192x192 (safe zone padding: 80% content size centered on solid background)
  const inner192 = await sharp(SRC)
    .resize(154, 154, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  await sharp({
    create: {
      width: 192,
      height: 192,
      channels: 4,
      background: { r: 10, g: 13, b: 20, alpha: 1 },
    },
  })
    .composite([{ input: inner192, gravity: "center" }])
    .png()
    .toFile(path.join(OUT_DIR, "maskable-icon-192x192.png"));
  console.log("✅ Created maskable-icon-192x192.png");

  // 4. Maskable 512x512 (safe zone padding: 80% content size centered on solid background)
  const inner512 = await sharp(SRC)
    .resize(410, 410, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 10, g: 13, b: 20, alpha: 1 },
    },
  })
    .composite([{ input: inner512, gravity: "center" }])
    .png()
    .toFile(path.join(OUT_DIR, "maskable-icon-512x512.png"));
  console.log("✅ Created maskable-icon-512x512.png");

  // 5. Google Play Store Console Icon (512x512 32-bit PNG, exact specs)
  await sharp(SRC)
    .resize(512, 512, { fit: "cover" })
    .png()
    .toFile(path.join(OUT_DIR, "playstore-icon-512x512.png"));
  console.log("✅ Created playstore-icon-512x512.png (Play Console ready)");

  console.log("🎉 All Android & Play Store icon assets generated successfully!");
}

generate().catch(console.error);


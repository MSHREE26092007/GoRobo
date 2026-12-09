import fs from "fs";

const files = fs.readdirSync("public/images/products");
console.log(`Total images in public/images/products: ${files.length}`);

const searchTerms = [
  "esp32", "arduino", "pico", "hc-sr04", "mpu", "dht", "soil",
  "sg90", "servo", "motor", "driver", "bldc", "esc", "propeller",
  "18650", "breadboard", "jumper", "relay", "oled", "sensor"
];

for (const term of searchTerms) {
  const matches = files.filter(f => f.toLowerCase().includes(term));
  console.log(`\n🔍 Matches for "${term}": (${matches.length})`);
  matches.slice(0, 4).forEach(m => console.log(`   - /images/products/${m}`));
}


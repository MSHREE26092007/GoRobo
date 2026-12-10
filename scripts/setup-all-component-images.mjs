import fs from "fs";
import path from "path";

const SRC_DIR = "public/images/products";
const APP_PUBLIC_DIR = "gorobo-app/public/images/products";

// Ensure destination directories exist
fs.mkdirSync(APP_PUBLIC_DIR, { recursive: true });

// Copy all images to gorobo-app/public/images/products
const allFiles = fs.readdirSync(SRC_DIR);
console.log(`Copying ${allFiles.length} product images to ${APP_PUBLIC_DIR}...`);

for (const file of allFiles) {
  const src = path.join(SRC_DIR, file);
  const dest = path.join(APP_PUBLIC_DIR, file);
  fs.copyFileSync(src, dest);
}

// Copy placeholder.svg and icons
if (fs.existsSync("public/placeholder.svg")) {
  fs.copyFileSync("public/placeholder.svg", "gorobo-app/public/placeholder.svg");
}

// Map short aliases in both directories so any requested URL works 100%
const ALIASES = {
  "esp32-nodemcu.png": "esp32-wroom-devikit-v1-30-pins.png",
  "arduino-uno-r3.png": "arduino-uno-r3-atmega328p-compaitable-dip-version.png",
  "esp32-cam.png": "esp32-cam-wifi-bluetooth-module-with-ov2640-2mp-camera-ideal-for-face-recognition-iot-projects.png",
  "raspberry-pi-pico.png": "esp32-c3-super-mini.png",
  "hc-sr04.png": "hc-sr04-ultrasonic-sensor-for-arduino-raspberry-pi.png",
  "mpu-6050.png": "mpu-6050-6-axis-accelerometer-gyroscope.png",
  "dht11.png": "dht11-temperature-and-humidity-sensor-module.png",
  "soil-moisture.png": "soil-moisture-sensor-module-for-arduino-raspberry-pi-smart-farming-projects.png",
  "sg90-servo.png": "towerpro-sg90-180-servo-motor-ideal-for-arduino-robots-diy-projects.png",
  "n20-motor.png": "n20-gear-motor-300rpm.png",
  "mg996r.png": "towerpro-mg995-metal-gear-servo-motor-180-degree-rotation.png",
  "l298n-driver.png": "l298n-dual-h-bridge-motor-driver-module-dc-stepper-motor-controller-for-arduino-raspberry-pi.png",
  "bo-motor.png": "bo-motor-100-rpm-dc-gear-motor-for-arduino-robots-diy-projects.png",
  "1000kv-bldc.png": "1000kv-bldc-brushless-motor-high-torque-motor-for-drones-rc-projects.png",
  "30a-esc.png": "30a-simonk-esc-brushless-motor-speed-controller-for-quadcopters-diy-drones.png",
  "f450-frame.png": "f550-drone-frame-with-landing-gears.png",
  "1045-props.png": "10x4-5-quadcopter-propeller-set-durable-drone-blades-for-diy-multi-rotors.png",
  "18650-battery.png": "18650-lithium-ion-battery-2200mah-3-7v-rechargable.png",
  "tp4056.png": "tp4056-type-c-18650-1-cell-lithium-ion-charger.png",
  "breadboard.png": "breadboard-400-points-solderless-prototyping-board-for-arduino-electronics-projects.png",
  "jumper-wires.png": "combo-jumper-wires-all-types-male-to-male-male-to-female-female-to-female-each-type-40-pieces.png"
};

for (const [alias, target] of Object.entries(ALIASES)) {
  const targetSrc = path.join(SRC_DIR, target);
  if (fs.existsSync(targetSrc)) {
    // Write in public/images/products
    fs.copyFileSync(targetSrc, path.join(SRC_DIR, alias));
    // Write in gorobo-app/public/images/products
    fs.copyFileSync(targetSrc, path.join(APP_PUBLIC_DIR, alias));
    console.log(`✅ Created alias: ${alias} -> ${target}`);
  } else {
    console.warn(`⚠️ Target missing for alias: ${target}`);
  }
}

console.log("Component images successfully populated and mirrored!");


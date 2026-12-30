# 3D models of products

"See the parts up close" on the homepage shows seven products. Each one shows its catalogue photo until there is a real 3D model of it. As soon as the model file is in `public/models/products` and the site is built again, the photo turns into a 3D model the visitor can rotate. Nothing else has to be changed.

Never put a stand-in or a model of a similar product here: visitors take it for the part they will receive.

## The files

| File name | Product in the catalogue |
|---|---|
| `esp32-devkit-v1-30pin.glb` | ESP32 WROOM DEVIKIT V1 30 Pins |
| `arduino-uno-r3-dip.glb` | Arduino Uno R3 ATmega328p Compaitable DIP Version |
| `n20-gear-motor-300rpm.glb` | N20 Gear Motor 300RPM |
| `mg995-servo.glb` | TowerPro MG995 Metal Gear Servo Motor 180 Degree Rotation |
| `hc-sr04.glb` | HC-SR04 Ultrasonic sensor for Arduino/Raspberry Pi |
| `bldc-2212-920kv.glb` | 920KV 2212 BLDC Motor |
| `4wd-chassis-kit.glb` | 4WD Robot Chassis Kit for Arduino & Raspberry Pi Smart Rover |

The names and products are set in `SHOWCASE` in `lib/homepage-experience.ts`. A model only shows while the catalogue still lists that exact product.

## What each model needs

- One GLB file (glTF 2.0) with its pictures inside.
- Real materials: colour, metalness, roughness, and a normal map for fine detail. Printed text belongs in the pictures.
- Lying or standing the way it would on a table, with up as +Y. Size does not matter; the site scales it.
- At most 4 MB and 150,000 triangles, so it runs well on phones.
- No Draco, Meshopt or KTX2 compression. They need code that the site's security rules block.
- A licence that allows use in a shop. Many free models online are for personal use only, or need the author's name shown.

## Making a file ready

This shrinks the pictures and stores the shapes compactly, without the compression the site blocks:

```bash
npx @gltf-transform/cli optimize in.glb public/models/products/mg995-servo.glb --compress quantize --texture-compress webp --texture-size 1024 --simplify false --flatten false --join false --instance false
```

Then check it. The test says in plain words what is wrong with a file:

```bash
pnpm vitest run lib/product-model-check.test.ts
```

## Photos

The small copies in `public/images/showcase` are made from the catalogue photos, which are 500 x 500. If the shop changes a product's photo, the new one shows by itself, just not in a small copy.

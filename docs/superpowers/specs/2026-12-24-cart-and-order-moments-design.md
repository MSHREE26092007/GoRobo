# Cart and order moments

> Update, 2026-12-29: the gripper is gone. The product's own photo now goes into the cart icon, with the
> same sounds and times (`components/motion/PhotoFlight.tsx`). The order scene is unchanged.

**Why:** adding to the cart and placing an order should feel like a robotics
store, be memorable, and make it obvious that the click worked.

## What the customer sees and hears

1. **Pick and place (about 1 s).** An orange gripper closes on the product
   picture, carries it along a glowing circuit trace and drops it into the cart.
   The cart bounces and shows "+1" (or the quantity added). Sound: motor whirr,
   grip click, metal clunk with a chime on landing. Fast repeated adds never wait.
2. **Packed and launched (about 3 s).** Ordered parts drop into a GoRoBo box, the
   lid closes, a drone lifts it away and the order details appear. Sound: parts
   landing, tape, propellers, a short finishing tune.

## Rules

- The order scene plays only after the server confirmed the order. A tap, or
  Escape, skips it. The order details are already loaded behind it.
- One on/off button for these sounds, remembered on the device: the existing
  customer order sound preference, also shown in the cart button's reach.
- Reduced motion: no gripper flight, no drone; a still confirmation instead.
- No 3D canvas on shop pages. The gripper, box and drone are small pictures
  rendered once from 3D models; the browser only moves them. Sound is generated.
- Prices, cart contents, payment and order requests are not touched.

## Approaches

- **Pre-rendered pictures of real 3D models, moved by the browser, with generated
  sound (chosen).** Realistic and light, reuses the fly-to-cart system and the
  order sound engine.
- Drawn vector artwork: lightest, but looks like a cartoon next to the homepage.
- 3D gripper and drone: closest to the homepage, but another WebGL scene on every
  shop page would bring the lag back.
- Recorded sound files: more lifelike, but need downloads and licences.

## Left to the builder

Exact timings, drawing details and sound levels.

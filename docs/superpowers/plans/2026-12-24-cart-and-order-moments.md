# Cart and Order Moments Implementation Plan

**Goal:** a robot gripper carries added products into the cart, and a box is packed
and flown away after a confirmed order, both with sound.

**Architecture:** pictures rendered from Blender models, moved with the Web
Animations API (runs off the main thread). Sound is synthesised on the existing order
audio context and obeys the existing customer sound preference.

**Spec:** `docs/superpowers/specs/2026-12-24-cart-and-order-moments-design.md`

## Global constraints

- No new dependency. No WebGL on shop pages. No change to cart, price or order logic.
- The order scene starts only after `placeOrder` resolved.
- `prefers-reduced-motion` gets no flight and no scene.

## Review focus

- Many fast clicks: at most 3 grippers at once; the cart always updates at once.
- Navigation right after adding ("Buy now"): the flight must not throw or stick.
- No cart button on screen: cart still reacts and the landing sound plays.
- Sound switched off, blocked or unsupported: nothing throws, visuals still run.
- Pictures missing or tab hidden: the order scene always ends and the receipt shows.

## Tasks

1. **Artwork** - `scripts/3d/build_moments.py` renders `public/moments/*.webp`
   (gripper body, left jaw, right jaw, box sheet, box front, drone). Under 150 KB total.
2. **Sound** - `lib/store-sounds.ts`: `playPickAndPlace(landsAt: number)`,
   `playLanding()`, `playPackAndLaunch(): () => void`, `scorePickAndPlace` and
   `scorePackAndLaunch` (pure note lists, tested). `lib/order-sounds.ts` exports
   `getOrderAudioContext()`. Muting stops sound that is already playing.
3. **Pick and place** - `lib/cart-flight.ts`: `flightRoute(from, to, viewport)` and
   `routeAt(route, t)` (tested: starts and ends exactly, stays on screen).
   `components/motion/PickAndPlace.tsx`; `FlyToCartContext.triggerFlyToCart(source,
   image, fallback, quantity = 1)`. Every add button uses it.
4. **Packed and launched** - `components/motion/OrderLaunch.tsx`
   (`parts: string[]`, `onDone(): void`), used by `app/cart/page.tsx`.
5. **Sound switch** - icon button in the header, same preference as the order sounds.
6. **Checks** - tests, types, lint, production build, browser runs on desktop and
   phone, reduced motion, skip, failed order, frame rate during the flight.

# The delivery map

**Switched off: the shop has no hubs.** It orders each part and sends it on, so the map is not shown anywhere, in previews either. The rest of this page is for the day the shop opens one.

"Our hubs in Chennai" on the homepage, and on the page of an order that is still under way, can show the shop's hubs on a real map.

## Which hubs shoppers see

Only the ones in `CONFIRMED_HUBS` in `lib/delivery-map.ts`. While that list is empty, the map is left out.

To confirm hubs, add their ids:

```ts
export const CONFIRMED_HUBS: readonly string[] = ["guindy", "tnagar"]
```

The ids are `guindy`, `annanagar`, `omr`, `tnagar`, `velachery`, `porur` and `tambaram`.

The positions in `CHENNAI_HUBS` (`lib/geolocation.ts`) are the middle of an area, not a street address, so the map does not zoom in further than a neighbourhood. Correct the latitude and longitude there if a hub is somewhere else. Nothing has to be drawn again as long as it lies between Avadi, Perambur, Vandalur and the coast.

## Why there is no rider

No order has a GPS position. The orders table has no field for one, and `lib/hyperlocal-tracking.ts` reads only the status and the time from a courier's tracking page. A rider on this map would be made up. To show a real one, a courier has to send the shop positions for each order.

## The pictures

`public/images/map` holds one picture of the whole city and 63 close-ups. A visitor loads only the close-ups in view. They are drawn from OpenStreetMap streets, published by Overture Maps, in the colours of the homepage. The licence (ODbL) asks for the credit line below the map; keep it.

To draw them again, for newer streets or other colours:

```bash
python scripts/map/prepare.py <work folder>
```

```bash
node scripts/map/draw.cjs <work folder> public/images/map
```

The first lines of both files say what to install.

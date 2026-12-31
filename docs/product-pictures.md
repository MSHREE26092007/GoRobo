# Product pictures

Go RoBo has no permission to use robu.in's photos, so the shop never shows a picture from another shop.

`ownPicture` in `lib/product-picture.ts` decides what a product shows:

1. The shop's own photo: a file in `public/images/products`, or one that staff uploaded.
2. Otherwise a free photo of the same kind of part from an open source, if there is one: a file in `public/images/components`.
3. Otherwise a drawing of that type of part, from `public/images/parts`.

The rule runs where products leave the database, in the bundled list, and again in the browser. The picture addresses in the database are left as they are; they are only not shown. `next.config.mjs` also stops the browser from loading pictures from other shops.

## Add a real photo

Take the photo yourself, or get written permission for it. Then on the staff screen (`/admin`), under **Components**:

1. Search for the part by name, and press its picture or **Edit**.
2. Press **Add photo** and take or choose a photo.
3. Look at it, then press **Save photo**. Customers see it within about a minute. **Save all**, at the bottom of the window, saves a chosen photo too, together with the price and stock.

**Remove photo** deletes the photo and puts back the picture the part had before.

Uploaded photos are in the shop's Postgres database, in the table `product_photos`. The shop makes this table with the first upload. No other table changes shape: the part's `image` holds the address of its photo, and `product_photos.previous_image` keeps the earlier one. Photos are not in Supabase, because that project can pause, and then every photo would be missing from the shop.

A photo is made at most 1000 pixels wide or high, usually under 100 KB. The place and phone details that a camera adds are taken out. After it is removed, a direct link to the photo can keep working for up to a day.

## Free photos

These photos come from open sources:

| Source | Licence |
|---|---|
| [Wikimedia Commons](https://commons.wikimedia.org) | CC0, public domain, CC BY or CC BY-SA, set per photo |
| [Zephyr Project](https://github.com/zephyrproject-rtos/zephyr) board pages | Apache 2.0 |
| [Espressif esp-dev-kits](https://github.com/espressif/esp-dev-kits) documentation | CC BY-SA 4.0 |
| The makers' own projects on GitHub: Waveshare, Adafruit, Sipeed, Hiwonder, LILYGO, SparkFun, Espressif, Upside Down Labs, OpenMV, BeagleBoard.org, NewAE and Muse Lab, and the PX4 and ArduPilot documentation (`scripts/photos/projects.json`) | Apache 2.0, MIT, CC BY or CC BY-SA, set per project |

A project is only used when its own licence covers the photo and the maker put the photo there. Not used: projects without a licence or under the GPL, and projects where other people added a maker's advertising photos (RT-Thread, and most photos in the PX4 and ArduPilot documentation).

These licences allow use in a shop, as long as the maker of the photo and the licence are named. So the product window and the 3D view show a credit under the photo, the page `/photo-credits` lists them all, and the product card says "Example photo".

Photos on robu.in, Components101, Robocraze, Mouser and DigiKey belong to those sites. Do not copy them without written permission.

A free photo is only shown for the exact product names listed with it, because a photo of a different part would mislead people. If a product is renamed, it goes back to its drawing until the new name is added.

To fetch the photos:

```bash
npx tsx scripts/fetch-missing-images.ts
```

The script reads the live catalogue and finds the products without a photo of the shop's own. It checks the licence of each photo listed in `scripts/photos/chosen.json`, cuts off the empty edges, and saves an 800 x 800 WebP file on white in `public/images/components`. It waits 1.5 seconds between downloads. The credits go to `lib/free-photos.json`. `scripts/image-audit-report.json` lists what was found, what was refused and why, and every product that still needs a photo. Nothing is written to the database.

To add a photo:

1. Find one in a source above and check that it shows the same kind of part.
2. Add it to `scripts/photos/chosen.json`: a short `key`, `from` (`commons`, `zephyr`, `esp-dev-kits` or a project from `projects.json`, such as `sipeed/sipeed_wiki`), the `file`, a `title` and the exact `products`. If needed add a `crop` (left, top, right and bottom, from 0 to 1) or a tidier name for the maker (`by`).
3. For a new project, read its licence file first. Then add it to `scripts/photos/projects.json` with the full commit, the owner that the licence names, and the licence. For MIT, link the licence to the project's own file at that commit.
4. Run the script. It refuses other licences, and photos that are too small: at least 500 pixels wide or high, with the part itself at least 380. Look at every new picture: crop away added text and logos, or leave the photo out. A computer rendering of a board is not a photo, so leave it out too.

To take a photo away, add `skip` to its entry in `chosen.json` with the reason, and run the script again.

## Which parts come first

The shop's normal order ("Featured") starts with parts that have a photo and are in stock: the shop's own photos, then the example photos, taking one part from each category in turn. Parts with a drawing follow. See `lib/featured-order.ts`. Search results and the price and name orders are not changed by this.

## Change which drawing a part gets

`BY_CATEGORY` lists every category under its drawing. `BY_NAME` is for parts that sit in another part's category, such as propellers among motors. Add an example to `lib/product-picture.test.ts` first.

A drawing shows the type of part, not the exact product, so each one is marked "DRAWING", and the product window says that it is not a photo.

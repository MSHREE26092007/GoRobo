# Product pictures

Go RoBo has no permission to use robu.in's photos, so the shop never shows a picture from another shop.

`ownPicture` in `lib/product-picture.ts` decides what a product shows:

1. The shop's own photo: a file in `public/images/products`, or one that staff uploaded.
2. Otherwise a free photo of the same kind of part from Wikimedia Commons, if there is one: a file in `public/images/free`.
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

These photos come from [Wikimedia Commons](https://commons.wikimedia.org). Their licences (CC0, public domain, CC BY and CC BY-SA) allow use in a shop, as long as the photographer and the licence are named. So the product window shows a credit under the photo, the page `/photo-credits` lists them all, and the product card says "Example photo".

A free photo is only shown for the exact product names listed with it, because a photo of a different part would mislead people. If a product is renamed, it goes back to its drawing until the new name is added.

To add one:

1. Find a photo on Commons and check that it shows the same kind of part.
2. Add it to `scripts/photos/chosen.json`: a short `key`, the `file` name on Commons, a `title`, the exact `products`, and if needed a `crop` or a tidier name for the photographer (`by`). The crop is left, top, right and bottom, from 0 to 1.
3. Run `python3 scripts/photos/add_free_photos.py`. It refuses licences that do not allow use in a shop, makes the small file, and writes the credits to `lib/free-photos.json`.

To take a photo away, remove it from `chosen.json`, delete its file in `public/images/free`, and run the script again.

## Change which drawing a part gets

`BY_CATEGORY` lists every category under its drawing. `BY_NAME` is for parts that sit in another part's category, such as propellers among motors. Add an example to `lib/product-picture.test.ts` first.

A drawing shows the type of part, not the exact product, so each one is marked "DRAWING", and the product window says that it is not a photo.

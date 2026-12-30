# Product pictures

Go RoBo has no permission to use robu.in's photos, so the shop never shows a picture from another site.

`ownPicture` in `lib/product-picture.ts` decides what a product shows:

1. The shop's own photo: a file in `public/images/products`, or one that staff uploaded.
2. Otherwise a drawing of that type of part, from `public/images/parts`.

The rule runs where products leave the database, in the bundled list, and again in the browser. The picture addresses in the database are left as they are; they are only not shown. `next.config.mjs` also stops the browser from loading pictures from other shops.

## Add a real photo

Take the photo yourself, or get written permission for it. Then on the staff screen (`/admin`), under **Components**:

1. Search for the part by name, and press its picture or **Edit**.
2. Press **Add photo** and take or choose a photo.
3. Look at it, then press **Save photo**. Customers see it within about a minute. **Save all**, at the bottom of the window, saves a chosen photo too, together with the price and stock.

**Remove photo** deletes the photo and puts back the picture the part had before.

Uploaded photos are in the shop's Postgres database, in the table `product_photos`. The shop makes this table with the first upload. No other table changes shape: the part's `image` holds the address of its photo, and `product_photos.previous_image` keeps the earlier one. Photos are not in Supabase, because that project can pause, and then every photo would be missing from the shop.

A photo is made at most 1000 pixels wide or high, usually under 100 KB. The place and phone details that a camera adds are taken out. After it is removed, a direct link to the photo can keep working for up to a day.

## Change which drawing a part gets

`BY_CATEGORY` lists every category under its drawing. `BY_NAME` is for parts that sit in another part's category, such as propellers among motors. Add an example to `lib/product-picture.test.ts` first.

A drawing shows the type of part, not the exact product, so each one is marked "DRAWING", and the product window says that it is not a photo.

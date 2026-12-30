# Product pictures

Go RoBo has no permission to use robu.in's photos, so the shop never shows a picture from another site.

`ownPicture` in `lib/product-picture.ts` decides what a product shows:

1. The shop's own photo: a file in `public/images/products`, or one in the shop's Supabase storage.
2. Otherwise a drawing of that type of part, from `public/images/parts`.

The rule runs where products leave the database, in the bundled list, and again in the browser. The picture addresses in the database are left as they are; they are only not shown. `next.config.mjs` also stops the browser from loading pictures from other shops.

## Add a real photo

Take the photo yourself, or get written permission for it. Put it in `public/images/products` and set the product's `image` in the database to `/images/products/<file name>`. The drawing goes away by itself.

## Change which drawing a part gets

`BY_CATEGORY` lists every category under its drawing. `BY_NAME` is for parts that sit in another part's category, such as propellers among motors. Add an example to `lib/product-picture.test.ts` first.

A drawing shows the type of part, not the exact product, so each one is marked "DRAWING", and the product window says that it is not a photo.

# The homepage video

The video behind the homepage title is set in `lib/hero-video.ts`. The files are in `public/videos`.

Until there is real footage, `placeholder` is `true`. Placeholders show on Vercel previews and in development only; the live shop keeps the 3D robot arm.

## What to film

One shot of a rover being built and then driving, 10 to 20 seconds, with the camera on a tripod.

| | Wide screens | Phones |
|---|---|---|
| Shape | 16:9, at least 1920 x 1080 | 9:16, at least 1080 x 1920 |
| Rover | right half, a little below the middle | lowest 40% of the picture |
| Leave calm and dark | left half, for the title and buttons | upper 60%, for the title and buttons |

- Film both shapes; cropping one from the other cuts the rover off.
- Start and end on the same view, such as the finished rover driving, so the loop does not jump.
- Sound is removed. Leave out faces, other brands and anything you do not have permission to show.

## Putting it in

`-an` removes the sound, and `+faststart` lets it play before it is fully downloaded.

```bash
ffmpeg -i wide.mov -an -vf "scale=1920:1080,fps=30" -c:v libx264 -profile:v high -pix_fmt yuv420p -preset veryslow -crf 27 -movflags +faststart public/videos/hero-wide.mp4
```

```bash
ffmpeg -i tall.mov -an -vf "scale=720:1280,fps=30" -c:v libx264 -profile:v high -pix_fmt yuv420p -preset veryslow -crf 27 -movflags +faststart public/videos/hero-tall.mp4
```

Take the still images from the first frame, so the change to the video cannot be seen:

```bash
ffmpeg -i public/videos/hero-wide.mp4 -frames:v 1 -quality 80 public/videos/hero-wide.webp
```

```bash
ffmpeg -i public/videos/hero-tall.mp4 -frames:v 1 -quality 80 public/videos/hero-tall.webp
```

Then point `HERO_VIDEO` at the four files, describe the footage in `label`, set `placeholder` to `false` and delete the placeholder files. `pnpm test lib/hero-video.test.ts` checks the file sizes, that there is no sound, and that no placeholder is left. If a file is too big, raise `-crf`.

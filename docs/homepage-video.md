# The homepage videos

Two places on the homepage play a video: the title at the top, and "From parts to a working robot" below it. Both are silent, loop, and show a still image on weak devices, on slow or metered connections and to visitors who prefer less motion.

# The title video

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

# The build story

The film in "From parts to a working robot" is set in `lib/build-film.ts`. It plays by itself, and scrolling through the section moves it along or back.

The film there now is not a placeholder. It was rendered frame by frame from the shop's own 3D rover (`components/3d/SequenceScene.tsx`, `sequence-timeline.ts`, `sequence-state.ts` and `lib/sequence-playhead.ts`). The site no longer runs those files; keep them to render the film again.

## What to film

One rover being built on a table or floor, 15 to 40 seconds, with the camera fixed. Speeding up or cutting is fine, as long as the camera and the light do not move.

| | Wide screens | Phones |
|---|---|---|
| Shape | 3:2, at least 1536 x 1024 | 9:16, at least 1080 x 1920 |
| Rover | right half | between 20% and 50% from the top |
| Leave calm and dark | left third, for the captions | top 20% and lower half, for the title and captions |

The story has five parts, in this order: loose parts, parts laid out in their places, the sensor being picked up, the parts going together, the finished rover driving. Keep a few seconds of driving after the rover is finished.

## Putting it in

Scrolling jumps around in the film, so it needs a full picture every 6 frames (`-g 6`) and no frames that depend on later ones (`-bf 0`). Without them scrolling stutters.

```bash
ffmpeg -i wide.mov -an -vf "scale=1536:1024,fps=24" -c:v libx264 -profile:v high -pix_fmt yuv420p -preset veryslow -crf 28 -g 6 -bf 0 -movflags +faststart public/videos/build-story-wide.mp4
```

```bash
ffmpeg -i tall.mov -an -vf "scale=720:1280,fps=24" -c:v libx264 -profile:v high -pix_fmt yuv420p -preset veryslow -crf 28 -g 6 -bf 0 -movflags +faststart public/videos/build-story-tall.mp4
```

The first image is the first frame. The second one, `-still`, is for visitors who get no film: pick a moment that shows the whole rover (here 5 seconds in).

```bash
ffmpeg -i public/videos/build-story-wide.mp4 -frames:v 1 -quality 80 public/videos/build-story-wide.webp
```

```bash
ffmpeg -ss 5 -i public/videos/build-story-wide.mp4 -frames:v 1 -quality 80 public/videos/build-story-wide-still.webp
```

Do the same for `build-story-tall`. Then set in `BUILD_FILM`:

- `steps`: the second at which each of the five captions starts,
- `finish`: the second at which the rover is finished, at least one second before the end,
- `label`: what the film shows, for people who cannot see it.

Both shapes need the same timing. `pnpm test lib/build-film.test.ts` checks the sizes, the timing, that there is no sound and that scrolling back will be smooth.

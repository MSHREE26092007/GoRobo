# The project simulator on the homepage

"Build, Simulate & Buy Real Robotics Projects" shows five parts of a project, the wires between them, and a test of its sensor. Everything that moves in it is a simulation; nothing in it is a live reading.

## The wires

They follow `generatePinoutConnections` in `lib/project-simulator.ts`, the same pin list as in the full simulator and in the firmware it writes. Change a pin there and the homepage follows. `lib/kit-wires.ts` picks the five parts and the order in which a signal runs through them, and `lib/harness.ts` works out how the cables hang.

## The distance test

The obstacle rover and the sonar radar show a rendered picture of a bench with a metre rule. The box is a second picture that is moved and scaled to stand exactly at the chosen distance. What happens at 25, 45 and 50 cm is in `reaction()` in `lib/kit-wires.ts`; a test compares those limits with the full simulator.

Sound needs 1.87 ms to a box at 32 cm and back. The waves are shown about 380 times slower.

With reduced motion, data saver or a weak device the box still follows the slider, but nothing moves by itself.

## Drawing the pictures again

```bash
python scripts/3d/build_bench.py public/images/bench wide-rover wide-radar tall-rover tall-radar wide-box tall-box
```

The first lines of the file say what to install. It takes about a quarter of an hour. Afterwards move `wide.json` and `tall.json` from `public/images/bench` to `lib/distance-bench-wide.json` and `lib/distance-bench-tall.json`; the site needs them to know where the rule and the box are.

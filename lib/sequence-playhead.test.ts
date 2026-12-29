import { describe, expect, it } from "vitest"
import { HOLD, PLAY, Playhead, REWIND } from "./sequence-playhead"

const FRAME = 1 / 60
function run(head: Playhead, seconds: number) {
  for (let t = 0; t < seconds; t += FRAME) head.tick(FRAME)
}

describe("assembly playhead", () => {
  it("plays from start to finish with nobody scrolling", () => {
    const head = new Playhead()
    run(head, PLAY / 2)
    expect(head.at).toBeGreaterThan(0.45)
    expect(head.at).toBeLessThan(0.55)
    run(head, PLAY / 2 + 1)
    expect(head.at).toBeCloseTo(1, 2)
    expect(head.step).toBe(4)
  })

  it("never stops: it takes the robot apart and builds it again", () => {
    const head = new Playhead()
    run(head, PLAY + HOLD + REWIND + PLAY / 2)
    expect(head.at).toBeGreaterThan(0.4)
    expect(head.at).toBeLessThan(0.55)
  })

  it("goes back to the first caption at once while it rewinds", () => {
    const head = new Playhead()
    run(head, PLAY + HOLD + REWIND / 3)
    expect(head.at).toBeGreaterThan(0.3)
    expect(head.step).toBe(0)
  })

  it("eases a large scroll in either direction without skipping the whole build", () => {
    const head = new Playhead()
    head.scroll(0.5)
    run(head, 0.5)
    expect(head.at).toBeGreaterThan(0.2)
    expect(head.at).toBeLessThan(0.3)
    run(head, 1)
    expect(head.at).toBeCloseTo(0.53, 1)
    head.scroll(-0.4)
    run(head, 1)
    expect(head.at).toBeLessThan(0.2)
  })

  it("does not add autoplay to a continuous scroll, then resumes", () => {
    const head = new Playhead()
    for (let i = 0; i < 30; i++) {
      head.scroll(0.01)
      run(head, 0.1)
    }
    run(head, 0.4)
    expect(head.at).toBeCloseTo(0.3, 2)
    run(head, 3)
    expect(head.at).toBeCloseTo(0.39, 2)
  })

  it("stays between start and finish however far the visitor scrolls", () => {
    const head = new Playhead()
    head.scroll(7)
    run(head, 1)
    expect(head.at).toBeLessThanOrEqual(1)
    head.scroll(-9)
    run(head, 0.2)
    expect(head.at).toBeGreaterThanOrEqual(0)
  })

  it("stands still when paused, but still follows scrolling", () => {
    const head = new Playhead()
    run(head, 3)
    head.playing = false
    run(head, 1)
    const { at } = head
    run(head, 10)
    expect(head.at).toBeCloseTo(at, 3)
    head.scroll(0.3)
    run(head, 1)
    expect(head.at).toBeCloseTo(at + 0.3, 2)
  })

  it("can be placed directly while no scene is drawing", () => {
    const head = new Playhead()
    head.scroll(0.7)
    head.settle()
    expect(head.at).toBeCloseTo(0.7)
    expect(head.step).toBe(3)
  })
})

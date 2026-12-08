import fs from "fs"
import os from "os"
import path from "path"
import { afterAll, describe, expect, it, vi } from "vitest"

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "gorobo-photos-test-"))
process.env.GOROBO_TEST_DATA_DIR = TEST_DIR

vi.mock("./postgres-db", () => ({
  isPostgresConfigured: () => false,
  queryNeon: vi.fn(),
}))

import { receivedPhotoSubmissionSchema } from "./validation"
import {
  deleteReceivedPhoto,
  getReceivedPhotosByOrder,
  saveReceivedPhotos,
} from "./received-photos-db"

afterAll(() => {
  try {
    fs.rmSync(TEST_DIR, { recursive: true, force: true })
  } catch {
    // ignore
  }
})

const SAMPLE_1X1_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

describe("received component photos validation & storage", () => {
  it("validates image data URLs and rejects invalid payloads", () => {
    const valid = receivedPhotoSubmissionSchema.safeParse({
      codeOrOrderId: "GRB-HAR02",
      customerNote: "All components received cleanly",
      photos: [
        {
          itemId: "GRB-1753",
          itemName: "ESP32 CAM WiFi Module Programmer board",
          imageDataUrl: SAMPLE_1X1_PNG,
          caption: "Board verified",
        },
      ],
    })
    expect(valid.success).toBe(true)

    const badMime = receivedPhotoSubmissionSchema.safeParse({
      codeOrOrderId: "GRB-HAR02",
      photos: [
        {
          itemId: "GRB-1753",
          itemName: "ESP32 CAM WiFi Module Programmer board",
          imageDataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
        },
      ],
    })
    expect(badMime.success).toBe(false)

    const empty = receivedPhotoSubmissionSchema.safeParse({
      codeOrOrderId: "GRB-HAR02",
      photos: [],
    })
    expect(empty.success).toBe(false)
  })

  it("saves, queries, and deletes received component photos cleanly", async () => {
    const testOrderId = `test-photo-order-${Date.now()}`
    const tracking = `GRB-PH${Math.random().toString(36).slice(2, 6).toUpperCase()}`

    const saved = await saveReceivedPhotos({
      orderId: testOrderId,
      trackingNumber: tracking,
      customerName: "Test Photo Customer",
      customerNote: "Verified all parts",
      photos: [
        {
          itemId: "all-components",
          itemName: "All Received Components (Complete Kit)",
          imageDataUrl: SAMPLE_1X1_PNG,
          caption: "Unpacked kit",
        },
      ],
    })

    expect(saved).toHaveLength(1)
    expect(saved[0].order_id).toBe(testOrderId)
    expect(saved[0].tracking_number).toBe(tracking)

    const fetched = await getReceivedPhotosByOrder(testOrderId, tracking)
    expect(fetched.some((p) => p.id === saved[0].id)).toBe(true)

    await deleteReceivedPhoto(saved[0].id)
    const afterDelete = await getReceivedPhotosByOrder(testOrderId, tracking)
    expect(afterDelete.some((p) => p.id === saved[0].id)).toBe(false)
  })
})

import {describe,it,expect,vi,beforeEach} from "vitest"
import {NextRequest} from "next/server"
const mocks=vi.hoisted(()=>({db:vi.fn(),after:vi.fn(),mail:vi.fn(),push:vi.fn(),wa:vi.fn()}))
vi.mock("@/lib/api-guard",()=>({guardApiRequest:async()=>null}))
vi.mock("@/lib/postgres-db",()=>({queryNeon:mocks.db}))
vi.mock("@/lib/background-task",()=>({scheduleAfterResponse:mocks.after}))
vi.mock("@/lib/email",()=>({sendInquiryEmail:mocks.mail}))
vi.mock("@/lib/notifications",()=>({dispatchSupport:mocks.wa}))
vi.mock("@/lib/support-push",()=>({notifyDevices:mocks.push}))
import {POST} from "@/app/api/support/route"
const call=(data:object)=>POST(new NextRequest("https://go-robo.vercel.app/api/support",{method:"POST",body:JSON.stringify(data)}))
describe("Support",()=>{
  beforeEach(()=>{vi.resetAllMocks();mocks.db.mockResolvedValue([{id:"123456789"}])})
  it("requires a phone for callbacks",async()=>{
    expect((await call({kind:"Callback",phone:"abc"})).status).toBe(400)
    expect(mocks.db).not.toHaveBeenCalled()
  })
  it("never confirms a failed save",async()=>{
    mocks.db.mockRejectedValueOnce(Error())
    expect((await call({kind:"Message",message:"help",phone:"9876543210"})).status).toBe(503)
    expect(mocks.after).not.toHaveBeenCalled()
  })
  it("shares only the server generated room and survives provider failures",async()=>{
    const r=await call({kind:"Audio room",room:"fake"})
    const body=await r.json()
    expect(body.room).toMatch(/^gorobo-support-/)
    expect(mocks.db.mock.calls[0][1][5]).toBe(body.room)
    mocks.mail.mockRejectedValue(Error())
    mocks.wa.mockResolvedValue("unconfigured")
    mocks.push.mockResolvedValue("accepted")
    await mocks.after.mock.calls[0][1]()
    expect(mocks.mail.mock.calls[0][0].message).toContain(body.room)
    expect(mocks.db.mock.calls[1][1]).toEqual(["123456789","failed","unconfigured","accepted"])
  })
})

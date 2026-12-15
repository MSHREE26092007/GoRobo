import {queryNeon} from "./postgres-db"
import {scheduleAfterResponse} from "./background-task"
import {sendInquiryEmail} from "./email"
import {dispatchSupport} from "./notifications"
import {notifyDevices} from "./support-push"

type RequestData={kind:string,name:string,phone?:string,email?:string,message:string}
export async function recordRequest(input:RequestData){
  const room=input.kind==="Audio room"?"gorobo-support-"+crypto.randomUUID():null
  const [ticket]=await queryNeon<{id:string}>(
    "INSERT INTO public.support_inbox(kind,name,phone,email,message,room) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
    [input.kind,input.name,input.phone||null,input.email||null,input.message,room])
  const ref=ticket.id.slice(0,8)
  scheduleAfterResponse("support",async()=>{
    const title="Go RoBo "+input.kind+" #"+ref
    const link="https://gorobo-admin.vercel.app/#support"
    const join=room?"\nJoin https://meet.jit.si/"+room+"#config.startWithVideoMuted=true":""
    const statuses=await Promise.all([
      sendInquiryEmail({
        customerName:input.name,customerEmail:input.email||"goroboservices@gmail.com",
        customerPhone:input.phone,subject:title,message:input.message+join+"\n"+link,source:input.kind
      }).then(r=>r.provider==="simulated"?"unconfigured":r.success?"accepted":"failed").catch(()=>"failed"),
      dispatchSupport(ticket.id,title+join+"\n"+link).catch(()=>"failed"),
      notifyDevices(title).catch(()=>"failed")
    ])
    await queryNeon("UPDATE public.support_inbox SET mail=$2,whatsapp=$3,push=$4 WHERE id=$1",[ticket.id,...statuses])
  })
  return {ref,room}
}

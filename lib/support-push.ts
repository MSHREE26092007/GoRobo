import {queryNeon} from "./postgres-db"
import webpush from "web-push"

export async function notifyDevices(message:string){
  const publicKey=process.env.SUPPORT_VAPID_PUBLIC
  const privateKey=process.env.SUPPORT_VAPID_PRIVATE
  if(!publicKey||!privateKey)return "unconfigured"
  const devices=await queryNeon<{endpoint:string,subscription:Parameters<typeof webpush.sendNotification>[0]}>("SELECT endpoint,subscription FROM public.support_devices")
  if(!devices.length)return "no devices"
  const sent=await Promise.allSettled(devices.map(async d=>{
    try{
      await webpush.sendNotification(d.subscription,message,{TTL:300,urgency:"high",timeout:8000,vapidDetails:{subject:"mailto:goroboservices@gmail.com",publicKey,privateKey}})
    }catch(e){
      if([404,410].includes((e as {statusCode:number}).statusCode))await queryNeon("DELETE FROM public.support_devices WHERE endpoint=$1",[d.endpoint])
      throw e
    }
  }))
  return sent.some(s=>s.status==="fulfilled")?"accepted":"failed"
}

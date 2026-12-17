import {NextRequest,NextResponse} from "next/server"
import {z} from "zod"
import {guardApiRequest} from "@/lib/api-guard"
import {recordRequest} from "@/lib/support"

const schema=z.object({
  kind:z.enum(["Callback","Audio room","Message"]),
  phone:z.string().trim().max(24).transform(s=>s.replace(/[ ()-]/g,"")).default(""),
  name:z.string().trim().max(100).default(""),
  message:z.string().trim().max(2000).default("")
})
export async function POST(req:NextRequest){
  const blocked=await guardApiRequest(req,{prefix:"support",maxRequests:5,windowMs:300000})
  if(blocked)return blocked
  const parsed=schema.safeParse(await req.json().catch(()=>null))
  if(!parsed.success)return NextResponse.json({error:"Please check your name and message length."},{status:400})
  const {kind,name,message,phone}=parsed.data
  if((kind!=="Audio room"||phone)&&! /^(?:(?:\+?91|0)?[6-9]\d{9}|\+[1-9]\d{7,14})$/.test(phone))
    return NextResponse.json({error:"Enter a 10-digit mobile number or include your international country code."},{status:400})
  if(kind==="Message"&&!message)return NextResponse.json({error:"Enter a message."},{status:400})
  try{
    const result=await recordRequest({kind,name:name||"Visitor",message:message||kind,phone})
    return NextResponse.json({success:true,...result},{status:201})
  }catch{return NextResponse.json({error:"Could not save your request. Try again or contact us on WhatsApp."},{status:503})}
}

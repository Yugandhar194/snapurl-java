import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import { get } from "@vercel/blob";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
const valid=/^[A-Za-z0-9_-]{3,40}$/;
const hashPass=p=>scryptSync(p,process.env.ABLY_API_KEY||"snaptalk-room-passcode",32);
const makeProof=(room,exp)=>createHmac("sha256",process.env.ABLY_API_KEY).update(room+":"+exp).digest("hex");
export async function POST(request){
 try{
  const {room,passcode=""}=await request.json();
  if(!valid.test(String(room||"")))return Response.json({error:"Invalid room ID."},{status:400,headers});
  const blob=await get("snaptalk-rooms/"+room+".json",{access:"private",useCache:false});
  if(!blob||blob.statusCode!==200)return Response.json({ok:true,requiresPasscode:false,proof:null},{headers});
  const record=JSON.parse(await new Response(blob.stream).text());
  if(!record.passcodeHash)return Response.json({ok:true,requiresPasscode:false,proof:null},{headers});
  if(typeof passcode!=="string"||!passcode)return Response.json({error:"This room requires a passcode.",requiresPasscode:true},{status:401,headers});
  const actual=hashPass(passcode),expected=Buffer.from(record.passcodeHash,"hex");
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return Response.json({error:"Incorrect passcode. Please try again.",requiresPasscode:true},{status:401,headers});
  const exp=Date.now()+3600000;
  return Response.json({ok:true,requiresPasscode:true,proof:room+"."+exp+"."+makeProof(room,exp)},{headers});
 }catch(e){console.error("SnapTalk passcode verification failed",e);return Response.json({error:"Could not verify this room passcode right now."},{status:503,headers})}
}

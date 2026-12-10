import { createClient } from "npm:@supabase/supabase-js@2.49.1";
const cors={"Access-Control-Allow-Origin":"https://app.usecia.com","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const hash=async(token:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,"0")).join("");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validExternal=(v:string)=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password}catch{return false}};
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return json({error:"Método inválido"},405);
 try{
  const body=await req.json();
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  if(body.action==="resolve"){
   if(typeof body.token!=="string"||!/^[A-Za-z0-9_-]{22}$/.test(body.token))return json({error:"Link inválido ou expirado"},404);
   const {data:link,error}=await admin.from("photo_share_links").select("evidence_id,workspace_id,storage_path,external_url,expires_at").eq("token_hash",await hash(body.token)).gt("expires_at",new Date().toISOString()).maybeSingle();
   if(error||!link)return json({error:"Link inválido ou expirado"},404);
   const {data:ev}=await admin.from("evidences").select("storage_path,external_url").eq("id",link.evidence_id).eq("workspace_id",link.workspace_id).maybeSingle();
   if(!ev)return json({error:"Foto indisponível"},404);
   if(link.storage_path){
    if(ev.storage_path!==link.storage_path||!link.storage_path.startsWith(link.workspace_id+"/"))return json({error:"Foto indisponível"},404);
    const seconds=Math.min(300,Math.floor((Date.parse(link.expires_at)-Date.now())/1000));
    if(seconds<=0)return json({error:"Link expirado"},404);
    const {data,error:signError}=await admin.storage.from("cia-evidencias").createSignedUrl(link.storage_path,seconds);
    if(signError||!data?.signedUrl)return json({error:"Foto indisponível"},404);
    return json({image_url:data.signedUrl});
   }
   if(ev.external_url!==link.external_url||!validExternal(link.external_url))return json({error:"Foto indisponível"},404);
   return json({image_url:link.external_url});
  }
  if(body.action!=="create")return json({error:"Ação inválida"},400);
  const auth=req.headers.get("Authorization")||"";
  if(!/^Bearer\s+\S+$/i.test(auth))return json({error:"Sessão necessária"},401);
  const client=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await client.auth.getUser();
  if(authError||!user)return json({error:"Sessão inválida"},401);
  if(!uuid.test(body.evidence_id||"")||!uuid.test(body.workspace_id||""))return json({error:"Foto inválida"},400);
  const {data:member}=await client.from("memberships").select("role").eq("workspace_id",body.workspace_id).eq("user_id",user.id).maybeSingle();
  if(!member||!["owner","admin","bko","analyst"].includes(member.role))return json({error:"Acesso não autorizado"},403);
  const {data:ev,error:readError}=await client.from("evidences").select("id,workspace_id,storage_path,external_url").eq("id",body.evidence_id).eq("workspace_id",body.workspace_id).maybeSingle();
  if(readError||!ev)return json({error:"Foto não autorizada"},403);
  let path:string|null=null,external:string|null=null;
  if(ev.storage_path){
   if(!ev.storage_path.startsWith(ev.workspace_id+"/"))return json({error:"Foto não autorizada"},403);
   const {data:probe,error:probeError}=await client.storage.from("cia-evidencias").createSignedUrl(ev.storage_path,60);
   if(probeError||!probe?.signedUrl)return json({error:"Foto indisponível"},404);
   path=ev.storage_path;
  }else if(ev.external_url&&validExternal(ev.external_url)){external=ev.external_url}
  else return json({error:"Foto indisponível"},404);
  const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const {error:insertError}=await admin.from("photo_share_links").insert({token_hash:await hash(token),evidence_id:ev.id,workspace_id:ev.workspace_id,created_by:user.id,storage_path:path,external_url:external});
  if(insertError)return json({error:"Não foi possível gerar o link"},500);
  return json({url:"https://app.usecia.com/#foto="+token,valid_hours:72});
 }catch{return json({error:"Não foi possível processar o link"},500)}
});

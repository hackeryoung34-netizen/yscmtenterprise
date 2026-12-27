const { neon } = require("@neondatabase/serverless");
const { randomUUID } = require("node:crypto");
const { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand, PutBucketCorsCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
let sqlClient;
function sql() {
  const url=process.env.STUDENT_DATABASE_URL||"";
  if(!url) throw new Error("Social database is not configured.");
  if(!sqlClient) sqlClient=neon(url);
  return sqlClient;
}
function send(res,status,data) {
  res.status(status).setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  return res.send(JSON.stringify(data));
}
function clean(v,max){return typeof v==="string"?v.trim().slice(0,max):"";}
const MEDIA_TYPES = new Map([
  ["image/jpeg",{kind:"image",ext:"jpg",max:15*1024*1024}],
  ["image/png",{kind:"image",ext:"png",max:15*1024*1024}],
  ["image/webp",{kind:"image",ext:"webp",max:15*1024*1024}],
  ["video/mp4",{kind:"video",ext:"mp4",max:50*1024*1024}],
  ["video/quicktime",{kind:"video",ext:"mov",max:50*1024*1024}],
  ["video/webm",{kind:"video",ext:"webm",max:50*1024*1024}]
]);
let mediaClient;
let mediaCorsReady;
function mediaStore(){
  if(!mediaClient){
    const e=process.env;
    for(const key of ["AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY","AWS_ENDPOINT_URL_S3","AWS_REGION"])if(!e[key])throw new Error("YSCMT Social media storage is not configured.");
    mediaClient=new S3Client({region:e.AWS_REGION,endpoint:e.AWS_ENDPOINT_URL_S3,forcePathStyle:true,credentials:{accessKeyId:e.AWS_ACCESS_KEY_ID,secretAccessKey:e.AWS_SECRET_ACCESS_KEY}});
  }
  return mediaClient;
}
function mediaBucket(){return process.env.YSCMT_SOCIAL_BUCKET||"yscmt-social-media";}
async function ensureMediaCors(){
  if(!mediaCorsReady){
    mediaCorsReady=mediaStore().send(new PutBucketCorsCommand({Bucket:mediaBucket(),CORSConfiguration:{CORSRules:[{
      AllowedOrigins:["https://www.yscmtenterprise.ng","https://yscmtenterprise.ng"],
      AllowedMethods:["GET","PUT","HEAD"],
      AllowedHeaders:["*"],
      ExposeHeaders:["ETag"],
      MaxAgeSeconds:3600
    }]}})).catch(error=>{mediaCorsReady=null;throw error;});
  }
  await mediaCorsReady;
}
async function signedMediaUrl(key){
  if(!key)return null;
  return getSignedUrl(mediaStore(),new GetObjectCommand({Bucket:mediaBucket(),Key:key}),{expiresIn:300});
}
async function checkUploadedObject(key,type,size){
  const head=await mediaStore().send(new HeadObjectCommand({Bucket:mediaBucket(),Key:key}));
  if(head.ContentType!==type||Number(head.ContentLength)!==Number(size))throw new Error("Uploaded file details could not be verified.");
  const object=await mediaStore().send(new GetObjectCommand({Bucket:mediaBucket(),Key:key,Range:"bytes=0-15"}));
  const bytes=Buffer.from(await object.Body.transformToByteArray());
  const valid=type==="image/jpeg"?bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255
    :type==="image/png"?bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    :type==="image/webp"?bytes.length>=12&&bytes.subarray(0,4).toString("ascii")==="RIFF"&&bytes.subarray(8,12).toString("ascii")==="WEBP"
    :type==="video/mp4"||type==="video/quicktime"?bytes.length>=8&&bytes.subarray(4,8).toString("ascii")==="ftyp"
    :type==="video/webm"?bytes.length>=4&&bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))
    :false;
  if(!valid)throw new Error("The uploaded file content does not match its selected media type.");
  return head;
}
async function mediaPresign(req,res){
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const purpose=clean(req.body&&req.body.purpose,12);
  const type=clean(req.body&&req.body.content_type,80).toLowerCase();
  const size=Number(req.body&&req.body.file_size_bytes);
  const rule=MEDIA_TYPES.get(type);
  if(!rule||!Number.isSafeInteger(size)||size<1||size>rule.max)return send(res,400,{error:"Unsupported file type or file is too large."});
  if(["avatar","cover"].includes(purpose)&&rule.kind!=="image")return send(res,415,{error:"Profile and cover photos must be images."});
  if(!["avatar","cover","post"].includes(purpose))return send(res,400,{error:"Invalid upload purpose."});
  try{
    await ensureMediaCors();
    const key="social/"+user.id+"/"+purpose+"/"+randomUUID()+"."+rule.ext;
    const command=new PutObjectCommand({Bucket:mediaBucket(),Key:key,ContentType:type,ContentLength:size});
    const url=await getSignedUrl(mediaStore(),command,{expiresIn:300});
    return send(res,200,{upload_url:url,object_key:key,content_type:type,file_size_bytes:size,headers:{"Content-Type":type},expires_in:300});
  }catch(error){console.error("[YSCMT Social media presign]",error.message);return send(res,503,{error:"Media upload is temporarily unavailable."});}
}
async function mediaProfile(req,res){
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const purpose=clean(req.body&&req.body.purpose,12);
  const key=clean(req.body&&req.body.object_key,240);
  const type=clean(req.body&&req.body.content_type,80).toLowerCase();
  const size=Number(req.body&&req.body.file_size_bytes);
  const rule=MEDIA_TYPES.get(type);
  if(!["avatar","cover"].includes(purpose)||!rule||rule.kind!=="image"||!key.startsWith("social/"+user.id+"/"+purpose+"/"))return send(res,400,{error:"Invalid profile image upload."});
  if(!Number.isSafeInteger(size)||size<1||size>rule.max)return send(res,400,{error:"Invalid image size."});
  try{
    await checkUploadedObject(key,type,size);
    const db=sql();
    await ensureProfile(user);
    if(purpose==="avatar")await db`update public.social_profiles set avatar_object_key=${key},updated_at=now() where user_id=${user.id}::uuid`;
    else await db`update public.social_profiles set cover_object_key=${key},updated_at=now() where user_id=${user.id}::uuid`;
    return send(res,200,{saved:true,purpose,url:await signedMediaUrl(key)});
  }catch(error){console.error("[YSCMT Social profile media]",error.message);return send(res,503,{error:"Could not save this profile image. Please try again."});}
}
async function sessionFor(req) {
  const [{auth},{fromNodeHeaders}]=await Promise.all([import("./social-auth.mjs"),import("better-auth/node")]);
  return auth.api.getSession({headers:fromNodeHeaders(req.headers)});
}
async function requireUser(req,res) {
  const session=await sessionFor(req);
  if(!session||!session.user){send(res,401,{error:"Sign in to continue."});return null;}
  if(session.user.emailVerified!==true){send(res,403,{error:"Verify your email address before using YSCMT Social."});return null;}
  return session.user;
}
async function ensureProfile(user) {
  const db=sql();
  const suffix=String(user.id).replace(/-/g,"").slice(-5);
  const base=(String(user.email||"member").split("@")[0].toLowerCase().normalize("NFKD").replace(/[^a-z0-9_]/g,"").slice(0,17)||"member");
  const username=(base+"_"+suffix).slice(0,24);
  const rows=await db`insert into public.social_profiles(user_id,username)
    values(${user.id}::uuid,${username})
    on conflict(user_id) do update set updated_at=public.social_profiles.updated_at
    returning username,bio`;
  return rows[0];
}
async function feed(req,res) {
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const session=await sessionFor(req);
  const user=session&&session.user&&session.user.emailVerified===true?session.user:null;
  const db=sql();
  const rows=await db`select p.id,p.body,p.visibility,p.created_at,
    u.id as author_id,u.name as author_name,u.image as author_image,sp.username,sp.avatar_object_key,
    (select count(*)::int from public.social_reactions r where r.post_id=p.id) as reaction_count,
    (select count(*)::int from public.social_comments c where c.post_id=p.id and c.status='published') as comment_count,
    coalesce((select json_agg(json_build_object('id',m.id,'object_key',m.object_key,'media_type',m.media_type,'content_type',m.content_type,'file_size_bytes',m.file_size_bytes) order by m.created_at) from public.social_post_media m where m.post_id=p.id),'[]'::json) as media,
    case when ${user?user.id:null}::uuid is null then null else (select r.reaction from public.social_reactions r where r.post_id=p.id and r.user_id=${user?user.id:null}::uuid limit 1) end as my_reaction,
    case when ${user?user.id:null}::uuid is null then false else exists(select 1 from public.social_follows f where f.follower_id=${user?user.id:null}::uuid and f.followed_id=p.user_id) end as is_following
    from public.social_posts p join social_auth."user" u on u.id=p.user_id
    join public.social_profiles sp on sp.user_id=u.id
    where p.status='published' and p.visibility='public'
      and not exists (select 1 from public.social_blocks b where
        (b.blocker_id=p.user_id and b.blocked_id=${user?user.id:"00000000-0000-0000-0000-000000000000"}::uuid)
        or (b.blocker_id=${user?user.id:"00000000-0000-0000-0000-000000000000"}::uuid and b.blocked_id=p.user_id))
    order by p.created_at desc limit 40`;
  const posts=await Promise.all(rows.map(async row=>{
    const items=Array.isArray(row.media)?row.media:[];
    const media=await Promise.all(items.map(async item=>({id:item.id,media_type:item.media_type,content_type:item.content_type,file_size_bytes:item.file_size_bytes,url:await signedMediaUrl(item.object_key)})));
    return {id:row.id,body:row.body,visibility:row.visibility,created_at:row.created_at,author_id:row.author_id,author_name:row.author_name,author_image:row.author_image,author_avatar_url:await signedMediaUrl(row.avatar_object_key),username:row.username,reaction_count:row.reaction_count,comment_count:row.comment_count,my_reaction:row.my_reaction,is_following:row.is_following,media};
  }));
  return send(res,200,{posts});
}
async function me(req,res) {
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const profile=await ensureProfile(user);
  const photos=await sql()`select avatar_object_key,cover_object_key from public.social_profiles where user_id=${user.id}::uuid`;
  return send(res,200,{user:{id:user.id,name:user.name,email:user.email,image:user.image||null},profile,avatar_url:await signedMediaUrl(photos[0]?.avatar_object_key),cover_url:await signedMediaUrl(photos[0]?.cover_object_key)});
}
async function profile(req,res) {
  const db=sql();
  if(req.method==="GET" && typeof req.query.username==="string") {
    const username=clean(req.query.username,24).toLowerCase();
    if(!/^[a-z0-9_]{3,24}$/.test(username))return send(res,400,{error:"Invalid username."});
    const rows=await db`select u.id,u.name,u.image,sp.username,sp.bio,sp.created_at,sp.avatar_object_key,sp.cover_object_key,
      (select count(*)::int from public.social_follows f where f.followed_id=u.id) as followers,
      (select count(*)::int from public.social_follows f where f.follower_id=u.id) as following
      from public.social_profiles sp join social_auth."user" u on u.id=sp.user_id
      where sp.username=${username} and u."emailVerified"=true limit 1`;
    if(!rows.length)return send(res,404,{error:"Profile not found."});
    const p=rows[0];
    return send(res,200,{profile:{id:p.id,name:p.name,image:p.image,username:p.username,bio:p.bio,created_at:p.created_at,followers:p.followers,following:p.following,avatar_url:await signedMediaUrl(p.avatar_object_key),cover_url:await signedMediaUrl(p.cover_object_key)}});
  }
  if(req.method==="GET") {
    const user=await requireUser(req,res);if(!user)return;
    const p=await ensureProfile(user);
    const rows=await db`select sp.username,sp.bio,sp.avatar_object_key,sp.cover_object_key,
      (select count(*)::int from public.social_follows f where f.followed_id=sp.user_id) as followers,
      (select count(*)::int from public.social_follows f where f.follower_id=sp.user_id) as following
      from public.social_profiles sp where sp.user_id=${user.id}::uuid`;
    return send(res,200,{profile:{username:p.username,bio:p.bio,followers:rows[0].followers,following:rows[0].following},avatar_url:await signedMediaUrl(rows[0].avatar_object_key),cover_url:await signedMediaUrl(rows[0].cover_object_key)});
  }
  if(req.method==="PATCH") {
    const user=await requireUser(req,res);if(!user)return;
    const username=clean(req.body&&req.body.username,24).toLowerCase();
    const bio=clean(req.body&&req.body.bio,240);
    if(!/^[a-z0-9_]{3,24}$/.test(username))return send(res,400,{error:"Username must be 3–24 characters using letters, numbers or underscore."});
    try {
      const rows=await db`update public.social_profiles set username=${username},bio=${bio},updated_at=now()
        where user_id=${user.id}::uuid returning username,bio`;
      if(!rows.length)return send(res,404,{error:"Profile not found."});
      return send(res,200,{profile:rows[0]});
    } catch(e) {
      if(e&&e.code==="23505")return send(res,409,{error:"That username is already taken."});
      throw e;
    }
  }
  res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}
async function createPost(req,res) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const body=clean(req.body&&req.body.body,5000);
  const visibility=req.body&&req.body.visibility==="followers"?"followers":"public";
  const media=Array.isArray(req.body&&req.body.media)?req.body.media:[];
  if(!body&&!media.length)return send(res,400,{error:"Write something or attach a photo/video before publishing."});
  if(media.length>4)return send(res,400,{error:"You can attach up to four files per post."});
  const db=sql(),verified=[];
  try{
    for(const item of media){
      const key=clean(item&&item.object_key,240),type=clean(item&&item.content_type,80).toLowerCase(),size=Number(item&&item.file_size_bytes),rule=MEDIA_TYPES.get(type);
      if(!rule||!key.startsWith("social/"+user.id+"/post/")||!Number.isSafeInteger(size)||size<1||size>rule.max)throw new Error("One of the attached files is invalid.");
      await checkUploadedObject(key,type,size);verified.push({key,type,size,kind:rule.kind});
    }
  }catch(error){return send(res,400,{error:error.message||"Could not verify attached media."});}
  const rows=await db`insert into public.social_posts(user_id,body,visibility)
    values(${user.id}::uuid,${body},${visibility}) returning id,body,visibility,created_at`;
  try{
    for(const item of verified)await db`insert into public.social_post_media(post_id,user_id,object_key,media_type,content_type,file_size_bytes)
      values(${rows[0].id}::uuid,${user.id}::uuid,${item.key},${item.kind},${item.type},${item.size})`;
  }catch(error){await db`delete from public.social_posts where id=${rows[0].id}::uuid and user_id=${user.id}::uuid`;throw error;}
  await ensureProfile(user);
  return send(res,201,{post:rows[0]});
}
async function react(req,res) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const postId=clean(req.body&&req.body.post_id,36);
  const kind=clean(req.body&&req.body.reaction,20)||"like";
  if(!/^[0-9a-f-]{36}$/i.test(postId)||!["like","love","celebrate","support"].includes(kind))return send(res,400,{error:"Invalid reaction."});
  const db=sql();
  const exists=await db`select id from public.social_posts where id=${postId}::uuid and status='published'`;
  if(!exists.length)return send(res,404,{error:"Post not found."});
  const removed=await db`delete from public.social_reactions where post_id=${postId}::uuid and user_id=${user.id}::uuid returning post_id`;
  if(!removed.length)await db`insert into public.social_reactions(post_id,user_id,reaction) values(${postId}::uuid,${user.id}::uuid,${kind}) on conflict(post_id,user_id) do update set reaction=excluded.reaction`;
  return send(res,200,{reacted:!removed.length});
}
async function comment(req,res) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const postId=clean(req.body&&req.body.post_id,36),body=clean(req.body&&req.body.body,1500);
  if(!/^[0-9a-f-]{36}$/i.test(postId)||!body)return send(res,400,{error:"A post and comment are required."});
  const db=sql();
  const rows=await db`insert into public.social_comments(post_id,user_id,body)
    select p.id,${user.id}::uuid,${body} from public.social_posts p
    where p.id=${postId}::uuid and p.status='published' returning id,body,created_at`;
  if(!rows.length)return send(res,404,{error:"Post not found."});
  return send(res,201,{comment:rows[0]});
}
async function follow(req,res) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const target=clean(req.body&&req.body.user_id,36);
  if(!/^[0-9a-f-]{36}$/i.test(target)||target===user.id)return send(res,400,{error:"Invalid profile."});
  const db=sql();
  const targetUser=await db`select id from social_auth."user" where id=${target}::uuid`;
  if(!targetUser.length)return send(res,404,{error:"Profile not found."});
  const blocked=await db`select 1 from public.social_blocks where (blocker_id=${user.id}::uuid and blocked_id=${target}::uuid) or (blocker_id=${target}::uuid and blocked_id=${user.id}::uuid) limit 1`;
  if(blocked.length)return send(res,403,{error:"You cannot follow this profile."});
  const deleted=await db`delete from public.social_follows where follower_id=${user.id}::uuid and followed_id=${target}::uuid returning follower_id`;
  if(!deleted.length)await db`insert into public.social_follows(follower_id,followed_id) values(${user.id}::uuid,${target}::uuid) on conflict do nothing`;
  return send(res,200,{following:!deleted.length});
}
async function report(req,res) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const targetType=clean(req.body&&req.body.target_type,20),targetId=clean(req.body&&req.body.target_id,36),reason=clean(req.body&&req.body.reason,500);
  if(!["post","comment","profile"].includes(targetType)||!/^[0-9a-f-]{36}$/i.test(targetId)||reason.length<3)return send(res,400,{error:"Choose an item and provide a short report reason."});
  const db=sql();
  await db`insert into public.social_reports(reporter_id,target_type,target_id,reason) values(${user.id}::uuid,${targetType},${targetId}::uuid,${reason})`;
  return send(res,201,{reported:true});
}
async function block(req,res) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const target=clean(req.body&&req.body.user_id,36);
  if(!/^[0-9a-f-]{36}$/i.test(target)||target===user.id)return send(res,400,{error:"Invalid profile."});
  const db=sql();
  const deleted=await db`delete from public.social_blocks where blocker_id=${user.id}::uuid and blocked_id=${target}::uuid returning blocker_id`;
  if(!deleted.length)await db`insert into public.social_blocks(blocker_id,blocked_id) values(${user.id}::uuid,${target}::uuid) on conflict do nothing`;
  return send(res,200,{blocked:!deleted.length});
}
async function authHandler(req,res) {
  const [{auth},{toNodeHandler}]=await Promise.all([import("./social-auth.mjs"),import("better-auth/node")]);
  const original=req.url||"/api/social/auth";
  const path=String(req.query&&req.query.social_path||"").replace(/^\/+/, "");
  const query={...(req.query||{})};delete query.route;delete query.social_path;
  const params=new URLSearchParams();
  for(const [k,v] of Object.entries(query)){if(Array.isArray(v))v.forEach(x=>params.append(k,String(x)));else if(v!==undefined)params.set(k,String(v));}
  req.url="/api/social/auth"+(path?"/"+path:"")+(params.size?"?"+params.toString():"");
  return toNodeHandler(auth)(req,res);
}
async function handler(req,res,action) {
  try {
    if(action==="auth")return await authHandler(req,res);
    if(action==="feed")return await feed(req,res);
    if(action==="media-presign")return await mediaPresign(req,res);
    if(action==="media-profile")return await mediaProfile(req,res);
    if(action==="me")return await me(req,res);
    if(action==="profile")return await profile(req,res);
    if(action==="posts")return await createPost(req,res);
    if(action==="react")return await react(req,res);
    if(action==="comments")return await comment(req,res);
    if(action==="follow")return await follow(req,res);
    if(action==="report")return await report(req,res);
    if(action==="block")return await block(req,res);
    return send(res,404,{error:"YSCMT Social route not found."});
  } catch(error) {
    console.error("[YSCMT Social]",error&&error.message?error.message:"Request failed");
    return send(res,503,{error:"YSCMT Social is temporarily unavailable."});
  }
}
module.exports={handler};

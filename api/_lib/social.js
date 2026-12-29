const { neon } = require("@neondatabase/serverless");
const { randomUUID, createHmac, timingSafeEqual } = require("node:crypto");
const { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand, PutBucketCorsCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
let sqlClient;
function sql() {
  const url=process.env.STUDENT_DATABASE_URL||"";
  if(!url) throw new Error("YSCMT database is not configured.");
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
const MAX_POST_MEDIA_BYTES=1024*1024*1024;
const MAX_PROFILE_IMAGE_BYTES=15*1024*1024;
const MEDIA_TYPES = new Map([
  ["image/jpeg",{kind:"image",ext:"jpg",max:MAX_POST_MEDIA_BYTES}],
  ["image/png",{kind:"image",ext:"png",max:MAX_POST_MEDIA_BYTES}],
  ["image/webp",{kind:"image",ext:"webp",max:MAX_POST_MEDIA_BYTES}],
  ["video/mp4",{kind:"video",ext:"mp4",max:MAX_POST_MEDIA_BYTES}],
  ["video/quicktime",{kind:"video",ext:"mov",max:MAX_POST_MEDIA_BYTES}],
  ["video/webm",{kind:"video",ext:"webm",max:MAX_POST_MEDIA_BYTES}]
]);
let mediaClient;
let mediaCorsReady;
function mediaStore(){
  if(!mediaClient){
    const e=process.env;
    for(const key of ["AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY","AWS_ENDPOINT_URL_S3","AWS_REGION"])if(!e[key])throw new Error("YSCMT media storage is not configured.");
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
  if(["avatar","cover"].includes(purpose)&&size>MAX_PROFILE_IMAGE_BYTES)return send(res,400,{error:"Profile and cover photos are limited to 15 MB."});
  if(!["avatar","cover","post","story"].includes(purpose))return send(res,400,{error:"Invalid upload purpose."});
  try{
    await ensureMediaCors();
    const key="social/"+user.id+"/"+purpose+"/"+randomUUID()+"."+rule.ext;
    const command=new PutObjectCommand({Bucket:mediaBucket(),Key:key,ContentType:type,ContentLength:size});
    const url=await getSignedUrl(mediaStore(),command,{expiresIn:300});
    return send(res,200,{upload_url:url,object_key:key,content_type:type,file_size_bytes:size,headers:{"Content-Type":type},expires_in:300});
  }catch(error){console.error("[YSCMT media presign]",error.message);return send(res,503,{error:"Media upload is temporarily unavailable."});}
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
  if(!Number.isSafeInteger(size)||size<1||size>MAX_PROFILE_IMAGE_BYTES)return send(res,400,{error:"Profile and cover photos are limited to 15 MB."});
  try{
    await checkUploadedObject(key,type,size);
    const db=sql();
    await ensureProfile(user);
    if(purpose==="avatar")await db`update public.social_profiles set avatar_object_key=${key},updated_at=now() where user_id=${user.id}::uuid`;
    else await db`update public.social_profiles set cover_object_key=${key},updated_at=now() where user_id=${user.id}::uuid`;
    return send(res,200,{saved:true,purpose,url:await signedMediaUrl(key)});
  }catch(error){console.error("[YSCMT profile media]",error.message);return send(res,503,{error:"Could not save this profile image. Please try again."});}
}
async function sessionFor(req) {
  const [{auth},{fromNodeHeaders}]=await Promise.all([import("./social-auth.mjs"),import("better-auth/node")]);
  return auth.api.getSession({headers:fromNodeHeaders(req.headers)});
}
async function requireUser(req,res) {
  const session=await sessionFor(req);
  if(!session||!session.user){send(res,401,{error:"Sign in to continue."});return null;}
  if(session.user.emailVerified!==true){send(res,403,{error:"Verify your email address before using YSCMT."});return null;}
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
  const [photos,security]=await Promise.all([
    sql()`select avatar_object_key,cover_object_key from public.social_profiles where user_id=${user.id}::uuid`,
    sql()`select coalesce("twoFactorEnabled",false) as two_factor_enabled from social_auth."user" where id=${user.id}::uuid`
  ]);
  return send(res,200,{user:{id:user.id,name:user.name,email:user.email,image:user.image||null,twoFactorEnabled:security[0]?.two_factor_enabled===true},profile,avatar_url:await signedMediaUrl(photos[0]?.avatar_object_key),cover_url:await signedMediaUrl(photos[0]?.cover_object_key)});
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
  const posts=await db`select p.id,p.user_id,u.name as author_name from public.social_posts p join social_auth."user" u on u.id=p.user_id where p.id=${postId}::uuid and p.status='published' and p.visibility='public'`;
  if(!posts.length)return send(res,404,{error:"Post not found."});
  const blocked=await db`select 1 from public.social_blocks where (blocker_id=${user.id}::uuid and blocked_id=${posts[0].user_id}::uuid) or (blocker_id=${posts[0].user_id}::uuid and blocked_id=${user.id}::uuid) limit 1`;
  if(blocked.length)return send(res,403,{error:"You cannot react to this post."});
  const current=await db`select reaction from public.social_reactions where post_id=${postId}::uuid and user_id=${user.id}::uuid limit 1`;
  if(current.length&&current[0].reaction===kind){
    await db`delete from public.social_reactions where post_id=${postId}::uuid and user_id=${user.id}::uuid`;
    return send(res,200,{reacted:false,reaction:null});
  }
  await db`insert into public.social_reactions(post_id,user_id,reaction) values(${postId}::uuid,${user.id}::uuid,${kind}) on conflict(post_id,user_id) do update set reaction=excluded.reaction,created_at=now()`;
  if(posts[0].user_id!==user.id){
    const labels={like:"liked",love:"loved",celebrate:"celebrated",support:"supported"};
    await db`insert into public.social_notifications(recipient_id,actor_id,notification_type,entity_id,message)
       select ${posts[0].user_id}::uuid,${user.id}::uuid,'reaction',${postId}::uuid,${clean(user.name,80)+" "+labels[kind]+" your post."}
       where coalesce((select reactions from public.social_notification_preferences where user_id=${posts[0].user_id}::uuid),true)`;
  }
  return send(res,200,{reacted:true,reaction:kind});
}
async function comment(req,res) {
  const db=sql();
  if(req.method==="GET"){
    const postId=clean(req.query&&req.query.post_id,36);
    if(!/^[0-9a-f-]{36}$/i.test(postId))return send(res,400,{error:"A valid post is required."});
    const viewer=await sessionFor(req),viewerId=viewer&&viewer.user&&viewer.user.emailVerified===true?viewer.user.id:null;
    const visible=await db`select p.id from public.social_posts p where p.id=${postId}::uuid and p.status='published' and p.visibility='public'
      and not exists(select 1 from public.social_blocks b where
        (b.blocker_id=p.user_id and b.blocked_id=${viewerId||"00000000-0000-0000-0000-000000000000"}::uuid)
        or (b.blocker_id=${viewerId||"00000000-0000-0000-0000-000000000000"}::uuid and b.blocked_id=p.user_id))`;
    if(!visible.length)return send(res,404,{error:"Post not found."});
    const rows=await db`select c.id,c.body,c.created_at,u.id as author_id,u.name as author_name,sp.username,sp.avatar_object_key
      from public.social_comments c join social_auth."user" u on u.id=c.user_id
      join public.social_profiles sp on sp.user_id=u.id
      where c.post_id=${postId}::uuid and c.status='published'
      and not exists(select 1 from public.social_blocks b where
        (b.blocker_id=c.user_id and b.blocked_id=${viewerId||"00000000-0000-0000-0000-000000000000"}::uuid)
        or (b.blocker_id=${viewerId||"00000000-0000-0000-0000-000000000000"}::uuid and b.blocked_id=c.user_id))
      order by c.created_at asc limit 50`;
    const comments=await Promise.all(rows.map(async row=>({...row,avatar_url:await signedMediaUrl(row.avatar_object_key)})));
    return send(res,200,{comments});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const postId=clean(req.body&&req.body.post_id,36),body=clean(req.body&&req.body.body,1500);
  if(!/^[0-9a-f-]{36}$/i.test(postId)||!body)return send(res,400,{error:"A post and comment are required."});
  const rows=await db`insert into public.social_comments(post_id,user_id,body)
    select p.id,${user.id}::uuid,${body} from public.social_posts p
    where p.id=${postId}::uuid and p.status='published' and p.visibility='public'
      and not exists(select 1 from public.social_blocks b where
        (b.blocker_id=p.user_id and b.blocked_id=${user.id}::uuid) or (b.blocker_id=${user.id}::uuid and b.blocked_id=p.user_id))
    returning id,body,created_at`;
  if(!rows.length)return send(res,404,{error:"Post not found or unavailable."});
  const owner=await db`select user_id from public.social_posts where id=${postId}::uuid`;
  if(owner.length&&owner[0].user_id!==user.id)await db`insert into public.social_notifications(recipient_id,actor_id,notification_type,entity_id,message)
     select ${owner[0].user_id}::uuid,${user.id}::uuid,'comment',${postId}::uuid,${clean(user.name,80)+" commented on your post."}
     where coalesce((select comments from public.social_notification_preferences where user_id=${owner[0].user_id}::uuid),true)`;
  return send(res,201,{comment:rows[0]});
}
async function connections(req,res) {
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const username=clean(req.query&&req.query.username,24).toLowerCase();
  const type=req.query&&req.query.type==="following"?"following":"followers";
  if(!/^[a-z0-9_]{3,24}$/.test(username))return send(res,400,{error:"Invalid profile."});
  const db=sql();
  const rows=await db`select sp.user_id from public.social_profiles sp join social_auth."user" u on u.id=sp.user_id
    where sp.username=${username} and u."emailVerified"=true limit 1`;
  if(!rows.length)return send(res,404,{error:"Profile not found."});
  const profileId=rows[0].user_id;
  const people=type==="followers"
    ? await db`select u.name,sp.username,sp.bio,sp.avatar_object_key from public.social_follows f
      join social_auth."user" u on u.id=f.follower_id join public.social_profiles sp on sp.user_id=u.id
      where f.followed_id=${profileId}::uuid and u."emailVerified"=true order by f.created_at desc limit 100`
    : await db`select u.name,sp.username,sp.bio,sp.avatar_object_key from public.social_follows f
      join social_auth."user" u on u.id=f.followed_id join public.social_profiles sp on sp.user_id=u.id
      where f.follower_id=${profileId}::uuid and u."emailVerified"=true order by f.created_at desc limit 100`;
  const result=[];
  for(const person of people)result.push({name:person.name,username:person.username,bio:person.bio,avatar_url:await signedMediaUrl(person.avatar_object_key)});
  return send(res,200,{type,people:result});
}
async function follow(req,res) {
  if(req.method==="GET"){
    const user=await requireUser(req,res);if(!user)return;
    const target=clean(req.query&&req.query.user_id,36);
    if(!/^[0-9a-f-]{36}$/i.test(target))return send(res,400,{error:"Invalid profile."});
    const rows=await sql()`select 1 from public.social_follows where follower_id=${user.id}::uuid and followed_id=${target}::uuid limit 1`;
    return send(res,200,{following:!!rows.length});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const target=clean(req.body&&req.body.user_id,36);
  if(!/^[0-9a-f-]{36}$/i.test(target)||target===user.id)return send(res,400,{error:"Invalid profile."});
  const db=sql();
  const targetUser=await db`select id from social_auth."user" where id=${target}::uuid`;
  if(!targetUser.length)return send(res,404,{error:"Profile not found."});
  const blocked=await db`select 1 from public.social_blocks where (blocker_id=${user.id}::uuid and blocked_id=${target}::uuid) or (blocker_id=${target}::uuid and blocked_id=${user.id}::uuid) limit 1`;
  if(blocked.length)return send(res,403,{error:"You cannot follow this profile."});
  const deleted=await db`delete from public.social_follows where follower_id=${user.id}::uuid and followed_id=${target}::uuid returning follower_id`;
  if(!deleted.length){
    const inserted=await db`insert into public.social_follows(follower_id,followed_id) values(${user.id}::uuid,${target}::uuid) on conflict do nothing returning follower_id`;
    if(inserted.length){
      await db`insert into public.social_notifications(recipient_id,actor_id,notification_type,entity_id,message)
        select ${target}::uuid,${user.id}::uuid,'follow',${user.id}::uuid,${clean(user.name,80)} || ' started following you.'
        where coalesce((select friend_requests from public.social_notification_preferences where user_id=${target}::uuid),true)`;
    }
  }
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
  const user=await requireUser(req,res);if(!user)return;
  const db=sql();
  if(req.method==="GET" && clean(req.query&&req.query.view,20)==="banks"){
    try{
      const data=await paystackApi("/bank?currency=NGN");
      const banks=Array.isArray(data)?data.filter(b=>b&&b.code&&b.name).map(b=>({name:String(b.name),code:String(b.code)})):[];
      return send(res,200,{banks});
    }catch(error){return send(res,503,{error:"Nigerian bank list is temporarily unavailable."});}
  }
  if(req.method==="GET"){
    const rows=await db`select b.blocked_id as user_id,u.name,sp.username,b.created_at from public.social_blocks b join social_auth."user" u on u.id=b.blocked_id left join public.social_profiles sp on sp.user_id=u.id where b.blocker_id=${user.id}::uuid order by b.created_at desc limit 200`;
    return send(res,200,{blocked_users:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const target=clean(req.body&&req.body.user_id,36);
  if(!/^[0-9a-f-]{36}$/i.test(target)||target===user.id)return send(res,400,{error:"Invalid profile."});
  const deleted=await db`delete from public.social_blocks where blocker_id=${user.id}::uuid and blocked_id=${target}::uuid returning blocker_id`;
  if(!deleted.length)await db`insert into public.social_blocks(blocker_id,blocked_id) values(${user.id}::uuid,${target}::uuid) on conflict do nothing`;
  return send(res,200,{blocked:!deleted.length});
}

async function friends(req,res) {
  const user=await requireUser(req,res);if(!user)return;
  const db=sql();
  if(req.method==="GET"){
    const friendsList=await db`SELECT fr.id,CASE WHEN fr.requester_id=${user.id}::uuid THEN fr.recipient_id ELSE fr.requester_id END AS user_id,u.name,sp.username,fr.updated_at
      FROM public.social_friend_requests fr JOIN social_auth."user" u ON u.id=CASE WHEN fr.requester_id=${user.id}::uuid THEN fr.recipient_id ELSE fr.requester_id END
      JOIN public.social_profiles sp ON sp.user_id=u.id
      WHERE fr.status='accepted' AND (fr.requester_id=${user.id}::uuid OR fr.recipient_id=${user.id}::uuid) ORDER BY fr.updated_at DESC LIMIT 200`;
    const incoming=await db`SELECT fr.id,fr.requester_id AS user_id,u.name,sp.username,fr.created_at FROM public.social_friend_requests fr
      JOIN social_auth."user" u ON u.id=fr.requester_id JOIN public.social_profiles sp ON sp.user_id=u.id
      WHERE fr.recipient_id=${user.id}::uuid AND fr.status='pending' ORDER BY fr.created_at DESC LIMIT 100`;
    const outgoing=await db`SELECT fr.id,fr.recipient_id AS user_id,u.name,sp.username,fr.created_at FROM public.social_friend_requests fr
      JOIN social_auth."user" u ON u.id=fr.recipient_id JOIN public.social_profiles sp ON sp.user_id=u.id
      WHERE fr.requester_id=${user.id}::uuid AND fr.status='pending' ORDER BY fr.created_at DESC LIMIT 100`;
    return send(res,200,{friends:friendsList,incoming,outgoing});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const action=clean(req.body&&req.body.action,12),target=clean(req.body&&req.body.user_id,36),requestId=clean(req.body&&req.body.request_id,36);
  if(action==="request"){
    if(!/^[0-9a-f-]{36}$/i.test(target)||target===user.id)return send(res,400,{error:"Invalid member."});
    const blocked=await db`SELECT 1 FROM public.social_blocks WHERE (blocker_id=${user.id}::uuid AND blocked_id=${target}::uuid) OR (blocker_id=${target}::uuid AND blocked_id=${user.id}::uuid) LIMIT 1`;
    if(blocked.length)return send(res,403,{error:"Friend requests are unavailable."});
    const targetRows=await db`SELECT id FROM social_auth."user" WHERE id=${target}::uuid AND "emailVerified"=true`;
    if(!targetRows.length)return send(res,404,{error:"Member not found."});
    const already=await db`SELECT id FROM public.social_friend_requests WHERE status='accepted' AND ((requester_id=${user.id}::uuid AND recipient_id=${target}::uuid) OR (requester_id=${target}::uuid AND recipient_id=${user.id}::uuid)) LIMIT 1`;
    if(already.length)return send(res,409,{error:"You are already friends."});
    const reverse=await db`SELECT id FROM public.social_friend_requests WHERE requester_id=${target}::uuid AND recipient_id=${user.id}::uuid AND status='pending' LIMIT 1`;
    if(reverse.length)return send(res,409,{error:"This member already sent you a request. Accept it in Friend Requests."});
    const rows=await db`INSERT INTO public.social_friend_requests(requester_id,recipient_id,status) VALUES(${user.id}::uuid,${target}::uuid,'pending')
      ON CONFLICT(requester_id,recipient_id) DO UPDATE SET status='pending',updated_at=now()
      WHERE public.social_friend_requests.status IN ('declined','cancelled') RETURNING id`;
    if(!rows.length)return send(res,409,{error:"A request is already pending."});
    await db`INSERT INTO public.social_notifications(recipient_id,actor_id,notification_type,entity_id,message)
       SELECT ${target}::uuid,${user.id}::uuid,'friend_request',${rows[0].id}::uuid,${clean(user.name,80)+" sent you a friend request."}
       WHERE coalesce((select friend_requests from public.social_notification_preferences where user_id=${target}::uuid),true)`;
    return send(res,201,{sent:true,request_id:rows[0].id});
  }
  if(["accept","decline"].includes(action)){
    if(!/^[0-9a-f-]{36}$/i.test(requestId))return send(res,400,{error:"Invalid request."});
    const status=action==="accept"?"accepted":"declined";
    const rows=await db`UPDATE public.social_friend_requests SET status=${status},updated_at=now() WHERE id=${requestId}::uuid AND recipient_id=${user.id}::uuid AND status='pending' RETURNING requester_id`;
    if(!rows.length)return send(res,404,{error:"Pending request not found."});
    if(action==="accept")await db`INSERT INTO public.social_notifications(recipient_id,actor_id,notification_type,entity_id,message)
       SELECT ${rows[0].requester_id}::uuid,${user.id}::uuid,'friend_accepted',${requestId}::uuid,${clean(user.name,80)+" accepted your friend request."}
       WHERE coalesce((select friend_requests from public.social_notification_preferences where user_id=${rows[0].requester_id}::uuid),true)`;
    return send(res,200,{[action]:true});
  }
  return send(res,400,{error:"Unknown action."});
}
async function discover(req,res){
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const q=clean(req.query&&req.query.q,60).replace(/[\\%_]/g," ").replace(/\s+/g," ").trim();
  if(q.length<2)return send(res,200,{members:[]});
  const db=sql();
  const rows=await db`SELECT u.id AS user_id,u.name,sp.username,sp.bio,sp.avatar_object_key,
    EXISTS(SELECT 1 FROM public.social_friend_requests fr WHERE fr.status='accepted' AND ((fr.requester_id=${user.id}::uuid AND fr.recipient_id=u.id) OR (fr.requester_id=u.id AND fr.recipient_id=${user.id}::uuid))) AS already_friends,
    EXISTS(SELECT 1 FROM public.social_friend_requests fr WHERE fr.status='pending' AND fr.requester_id=${user.id}::uuid AND fr.recipient_id=u.id) AS request_pending,
    EXISTS(SELECT 1 FROM public.social_friend_requests fr WHERE fr.status='pending' AND fr.requester_id=u.id AND fr.recipient_id=${user.id}::uuid) AS incoming_request
    FROM social_auth."user" u JOIN public.social_profiles sp ON sp.user_id=u.id
    WHERE u."emailVerified"=true AND u.id<>${user.id}::uuid
      AND (u.name ILIKE ('%'||${q}||'%') OR sp.username ILIKE ('%'||${q}||'%') OR coalesce(sp.bio,'') ILIKE ('%'||${q}||'%'))
      AND NOT EXISTS(SELECT 1 FROM public.social_blocks b WHERE (b.blocker_id=${user.id}::uuid AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=${user.id}::uuid))
    ORDER BY sp.username ASC LIMIT 25`;
  const members=await Promise.all(rows.map(async row=>({user_id:row.user_id,name:row.name,username:row.username,bio:row.bio||"",avatar_url:await signedMediaUrl(row.avatar_object_key),already_friends:row.already_friends,request_pending:row.request_pending,incoming_request:row.incoming_request})));
  return send(res,200,{members});
}
async function sessions(req,res){
  const active=await sessionFor(req);
  if(!active||!active.user){return send(res,401,{error:"Sign in to continue."});}
  if(active.user.emailVerified!==true)return send(res,403,{error:"Verify your email address before using YSCMT."});
  const db=sql(),currentId=active.session&&active.session.id;
  if(req.method==="GET"){
    const rows=await db`select id,"createdAt" as created_at,"updatedAt" as updated_at,"expiresAt" as expires_at,"ipAddress" as ip_address,"userAgent" as user_agent from social_auth.session where "userId"=${active.user.id}::uuid order by "createdAt" desc limit 50`;
    return send(res,200,{sessions:rows.map(row=>({...row,current:row.id===currentId}))});
  }
  if(req.method==="POST"){
    const body=req.body||{};
    if(body.revoke_others===true){
      const rows=await db`delete from social_auth.session where "userId"=${active.user.id}::uuid and id<>${currentId}::uuid returning id`;
      return send(res,200,{revoked_count:rows.length});
    }
    const target=clean(body.session_id,36);
    if(!/^[0-9a-f-]{36}$/i.test(target))return send(res,400,{error:"Choose a valid sign-in session."});
    if(target===currentId)return send(res,400,{error:"You cannot revoke the session you are currently using. Sign out to end it."});
    const rows=await db`delete from social_auth.session where id=${target}::uuid and "userId"=${active.user.id}::uuid returning id`;
    if(!rows.length)return send(res,404,{error:"That session was not found or has already ended."});
    return send(res,200,{revoked:true});
  }
  res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}
async function securityEvents(req,res){
  const user=await requireUser(req,res);if(!user)return;
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const rows=await sql()`select event_type,ip_address,user_agent,created_at
    from public.social_security_events
    where user_id=${user.id}::uuid
    order by created_at desc limit 30`;
  return send(res,200,{events:rows});
}
async function notificationPreferences(req,res){
  const user=await requireUser(req,res);if(!user)return;
  const db=sql();
  if(req.method==="GET"){
    const rows=await db`insert into public.social_notification_preferences(user_id) values(${user.id}::uuid)
      on conflict(user_id) do update set user_id=excluded.user_id
      returning friend_requests,comments,reactions,messages`;
    return send(res,200,{preferences:rows[0]});
  }
  if(req.method==="PATCH"){
    const body=req.body||{},keys=["friend_requests","comments","reactions","messages"];
    if(keys.some(key=>typeof body[key]!=="boolean"))return send(res,400,{error:"Choose on or off for each notification category."});
    const rows=await db`insert into public.social_notification_preferences(user_id,friend_requests,comments,reactions,messages,updated_at)
      values(${user.id}::uuid,${body.friend_requests},${body.comments},${body.reactions},${body.messages},now())
      on conflict(user_id) do update set friend_requests=excluded.friend_requests,comments=excluded.comments,reactions=excluded.reactions,messages=excluded.messages,updated_at=now()
      returning friend_requests,comments,reactions,messages`;
    return send(res,200,{saved:true,preferences:rows[0]});
  }
  res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}
async function notifications(req,res){
  const user=await requireUser(req,res);if(!user)return;
  const db=sql();
  if(req.method==="GET"){
    const rows=await db`SELECT n.id,n.notification_type,n.entity_id,n.message,n.read_at,n.created_at,u.name AS actor_name,sp.username AS actor_username
      FROM public.social_notifications n LEFT JOIN social_auth."user" u ON u.id=n.actor_id LEFT JOIN public.social_profiles sp ON sp.user_id=n.actor_id
      WHERE n.recipient_id=${user.id}::uuid ORDER BY n.created_at DESC LIMIT 100`;
    const unread=await db`SELECT count(*)::int AS count FROM public.social_notifications WHERE recipient_id=${user.id}::uuid AND read_at IS NULL`;
    return send(res,200,{notifications:rows,unread_count:unread[0].count});
  }
  if(req.method==="PATCH"){
    const id=clean(req.body&&req.body.id,36);
    if(id&&/^[0-9a-f-]{36}$/i.test(id))await db`UPDATE public.social_notifications SET read_at=now() WHERE id=${id}::uuid AND recipient_id=${user.id}::uuid`;
    else if(req.body&&req.body.all===true)await db`UPDATE public.social_notifications SET read_at=now() WHERE recipient_id=${user.id}::uuid AND read_at IS NULL`;
    else return send(res,400,{error:"Choose a notification or mark all as read."});
    return send(res,200,{updated:true});
  }
  res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}
async function messages(req,res){
  const user=await requireUser(req,res);if(!user)return;
  const db=sql();
  if(req.method==="GET"){
    const cid=clean(req.query&&req.query.conversation_id,36);
    if(cid){
      if(!/^[0-9a-f-]{36}$/i.test(cid))return send(res,400,{error:"Invalid conversation."});
      const member=await db`SELECT 1 FROM public.social_conversation_members WHERE conversation_id=${cid}::uuid AND user_id=${user.id}::uuid`;
      if(!member.length)return send(res,404,{error:"Conversation not found."});
      const rows=await db`SELECT m.id,m.sender_id,m.body,m.created_at,m.read_at,u.name AS sender_name FROM public.social_messages m
        JOIN social_auth."user" u ON u.id=m.sender_id WHERE m.conversation_id=${cid}::uuid ORDER BY m.created_at ASC LIMIT 200`;
      await db`UPDATE public.social_messages SET read_at=now() WHERE conversation_id=${cid}::uuid AND sender_id<>${user.id}::uuid AND read_at IS NULL`;
      return send(res,200,{messages:rows});
    }
    const rows=await db`SELECT c.id AS conversation_id,c.updated_at,
      (SELECT u.name FROM public.social_conversation_members cm JOIN social_auth."user" u ON u.id=cm.user_id WHERE cm.conversation_id=c.id AND cm.user_id<>${user.id}::uuid LIMIT 1) AS other_name,
      (SELECT sp.username FROM public.social_conversation_members cm JOIN public.social_profiles sp ON sp.user_id=cm.user_id WHERE cm.conversation_id=c.id AND cm.user_id<>${user.id}::uuid LIMIT 1) AS other_username,
      (SELECT m.body FROM public.social_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
      (SELECT count(*)::int FROM public.social_messages m WHERE m.conversation_id=c.id AND m.sender_id<>${user.id}::uuid AND m.read_at IS NULL) AS unread_count
      FROM public.social_conversations c JOIN public.social_conversation_members mine ON mine.conversation_id=c.id AND mine.user_id=${user.id}::uuid
      ORDER BY c.updated_at DESC LIMIT 100`;
    return send(res,200,{conversations:rows});
  }
  if(req.method==="POST"){
    const recipient=clean(req.body&&req.body.recipient_id,36),body=clean(req.body&&req.body.body,5000);
    if(!/^[0-9a-f-]{36}$/i.test(recipient)||recipient===user.id||!body)return send(res,400,{error:"Choose a friend and enter a message."});
    const blocked=await db`SELECT 1 FROM public.social_blocks WHERE (blocker_id=${user.id}::uuid AND blocked_id=${recipient}::uuid) OR (blocker_id=${recipient}::uuid AND blocked_id=${user.id}::uuid) LIMIT 1`;
    const friend=await db`SELECT 1 FROM public.social_friend_requests WHERE status='accepted' AND ((requester_id=${user.id}::uuid AND recipient_id=${recipient}::uuid) OR (requester_id=${recipient}::uuid AND recipient_id=${user.id}::uuid)) LIMIT 1`;
    if(blocked.length||!friend.length)return send(res,403,{error:"Messaging is available to friends only."});
    const found=await db`SELECT c.id FROM public.social_conversations c
      JOIN public.social_conversation_members a ON a.conversation_id=c.id AND a.user_id=${user.id}::uuid
      JOIN public.social_conversation_members b ON b.conversation_id=c.id AND b.user_id=${recipient}::uuid
      WHERE c.conversation_type='direct' AND (SELECT count(*) FROM public.social_conversation_members x WHERE x.conversation_id=c.id)=2
      ORDER BY c.created_at DESC LIMIT 1`;
    let cid=found[0]?.id;
    if(!cid){
      const created=await db`INSERT INTO public.social_conversations(conversation_type) VALUES('direct') RETURNING id`;cid=created[0].id;
      await db`INSERT INTO public.social_conversation_members(conversation_id,user_id) VALUES(${cid}::uuid,${user.id}::uuid),(${cid}::uuid,${recipient}::uuid)`;
    }
    const inserted=await db`INSERT INTO public.social_messages(conversation_id,sender_id,body) VALUES(${cid}::uuid,${user.id}::uuid,${body}) RETURNING id,body,created_at`;
    await db`UPDATE public.social_conversations SET updated_at=now() WHERE id=${cid}::uuid`;
    await db`INSERT INTO public.social_notifications(recipient_id,actor_id,notification_type,entity_id,message)
       SELECT ${recipient}::uuid,${user.id}::uuid,'message',${cid}::uuid,${clean(user.name,80)+" sent you a message."}
       WHERE coalesce((select messages from public.social_notification_preferences where user_id=${recipient}::uuid),true)`;
    return send(res,201,{conversation_id:cid,message:inserted[0]});
  }
  res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}


async function stories(req,res) {
  const db=sql();
  if(req.method==="GET"){
    const session=await sessionFor(req);
    const viewer=session&&session.user&&session.user.emailVerified===true?session.user:null;
    const viewerId=viewer?viewer.id:"00000000-0000-0000-0000-000000000000";
    const rows=await db`select s.id,s.user_id,s.object_key,s.media_type,s.content_type,s.caption,s.visibility,s.created_at,s.expires_at,
      u.name as author_name,sp.username,sp.avatar_object_key,
      (select count(*)::int from public.social_story_views v where v.story_id=s.id) as view_count,
      exists(select 1 from public.social_story_views v where v.story_id=s.id and v.viewer_id=${viewerId}::uuid) as viewed_by_me
      from public.social_stories s
      join social_auth."user" u on u.id=s.user_id
      join public.social_profiles sp on sp.user_id=s.user_id
      where s.expires_at>now()
        and (s.user_id=${viewerId}::uuid or s.visibility='public' or
          (s.visibility='followers' and exists(select 1 from public.social_follows f where f.follower_id=${viewerId}::uuid and f.followed_id=s.user_id)))
        and not exists(select 1 from public.social_blocks b where
          (b.blocker_id=s.user_id and b.blocked_id=${viewerId}::uuid) or
          (b.blocker_id=${viewerId}::uuid and b.blocked_id=s.user_id))
      order by s.created_at desc limit 80`;
    const items=await Promise.all(rows.map(async r=>({
      id:r.id,user_id:r.user_id,author_name:r.author_name,username:r.username,
      avatar_url:await signedMediaUrl(r.avatar_object_key),media_type:r.media_type,
      content_type:r.content_type,url:await signedMediaUrl(r.object_key),caption:r.caption,
      visibility:r.visibility,created_at:r.created_at,expires_at:r.expires_at,
      view_count:r.view_count,viewed_by_me:r.viewed_by_me,is_mine:!!viewer&&r.user_id===viewer.id
    })));
    return send(res,200,{stories:items});
  }
  if(req.method==="POST"){
    const user=await requireUser(req,res);if(!user)return;
    const key=clean(req.body&&req.body.object_key,240);
    const type=clean(req.body&&req.body.content_type,80).toLowerCase();
    const size=Number(req.body&&req.body.file_size_bytes);
    const caption=clean(req.body&&req.body.caption,280);
    const visibility=req.body&&req.body.visibility==="followers"?"followers":"public";
    const rule=MEDIA_TYPES.get(type);
    if(!rule||!key.startsWith("social/"+user.id+"/story/")||!Number.isSafeInteger(size)||size<1||size>MAX_POST_MEDIA_BYTES)
      return send(res,400,{error:"Invalid story upload."});
    try{
      await checkUploadedObject(key,type,size);
      await ensureProfile(user);
      const rows=await db`insert into public.social_stories(user_id,object_key,media_type,content_type,file_size_bytes,caption,visibility)
        values(${user.id}::uuid,${key},${rule.kind},${type},${size},${caption},${visibility})
        returning id,created_at,expires_at`;
      return send(res,201,{story:rows[0]});
    }catch(error){
      console.error("[YSCMT story publish]",error.message);
      return send(res,400,{error:error.message||"Could not publish this story."});
    }
  }
  if(req.method==="DELETE"){
    const user=await requireUser(req,res);if(!user)return;
    const id=clean(req.query&&req.query.id,36);
    if(!/^[0-9a-f-]{36}$/i.test(id))return send(res,400,{error:"A valid story is required."});
    const rows=await db`delete from public.social_stories where id=${id}::uuid and user_id=${user.id}::uuid returning object_key`;
    if(!rows.length)return send(res,404,{error:"Story not found or you do not own it."});
    try{await mediaStore().send(new DeleteObjectCommand({Bucket:mediaBucket(),Key:rows[0].object_key}));}
    catch(error){console.error("[YSCMT story delete storage]",error.message);}
    return send(res,200,{deleted:true});
  }
  res.setHeader("Allow","GET, POST, DELETE");return send(res,405,{error:"Method not allowed."});
}
async function cleanupExpiredStories(req,res){
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const secret=process.env.CRON_SECRET;
  const authorization=String(req.headers.authorization||"");
  if(!secret||authorization!=="Bearer "+secret)return send(res,401,{error:"Unauthorized."});
  const db=sql();
  const expired=await db`select id,object_key from public.social_stories
    where expires_at<=now()
    order by expires_at asc
    limit 100`;
  let deleted=0,failed=0;
  for(const item of expired){
    if(!/^social\/[0-9a-f-]{36}\/story\/[0-9a-f-]{36}\.(jpg|png|webp|mp4|mov|webm)$/i.test(item.object_key)){
      failed++;continue;
    }
    try{
      await mediaStore().send(new DeleteObjectCommand({Bucket:mediaBucket(),Key:item.object_key}));
      await db`delete from public.social_stories where id=${item.id}::uuid and expires_at<=now()`;
      deleted++;
    }catch(error){
      failed++;
      console.error("[YSCMT expired story cleanup]",item.id,error.message);
    }
  }
  return send(res,200,{ok:true,checked:expired.length,deleted,failed,remaining_batch:expired.length===100});
}
async function storyView(req,res){
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const id=clean(req.body&&req.body.story_id,36);
  if(!/^[0-9a-f-]{36}$/i.test(id))return send(res,400,{error:"A valid story is required."});
  const db=sql();
  const rows=await db`select s.id,s.user_id from public.social_stories s
    where s.id=${id}::uuid and s.expires_at>now()
      and (s.user_id=${user.id}::uuid or s.visibility='public' or
        (s.visibility='followers' and exists(select 1 from public.social_follows f where f.follower_id=${user.id}::uuid and f.followed_id=s.user_id)))
      and not exists(select 1 from public.social_blocks b where
        (b.blocker_id=s.user_id and b.blocked_id=${user.id}::uuid) or (b.blocker_id=${user.id}::uuid and b.blocked_id=s.user_id))`;
  if(!rows.length)return send(res,404,{error:"Story not found."});
  if(rows[0].user_id!==user.id)await db`insert into public.social_story_views(story_id,viewer_id) values(${id}::uuid,${user.id}::uuid) on conflict(story_id,viewer_id) do nothing`;
  const counts=await db`select count(*)::int as view_count from public.social_story_views where story_id=${id}::uuid`;
  return send(res,200,{viewed:true,view_count:counts[0].view_count});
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
async function paystackApi(path,options={}) {
  const key=process.env.PAYSTACK_SECRET_KEY||"";
  if(!key)throw new Error("Paystack transfer credentials are not configured.");
  const response=await fetch("https://api.paystack.co"+path,{
    ...options,
    headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json",...(options.headers||{})}
  });
  let data={};try{data=await response.json();}catch{}
  if(!response.ok||data.status!==true)throw new Error("Paystack could not complete the bank verification request.");
  return data.data;
}
function normalizedAccountName(value){return String(value||"").trim().replace(/\s+/g," ").toLocaleLowerCase("en");}

async function creatorMonetization(req,res) {
  const user=await requireUser(req,res);if(!user)return;
  const db=sql();
  if(req.method==="GET"){
    const rows=await db`select
      (select count(*)::bigint from public.social_follows f join social_auth."user" u on u.id=f.follower_id where f.followed_id=${user.id}::uuid and u."emailVerified"=true) as followers,
      a.status,a.revenue_share_percent,a.applied_at,a.review_note
      from (select 1) seed left join public.social_creator_applications a on a.user_id=${user.id}::uuid`;
    const revenue=await db`select coalesce(sum(creator_share_minor) filter(where status='confirmed'),0)::bigint as earned_minor,
      coalesce(sum(creator_share_minor) filter(where status='reversed'),0)::bigint as reversed_minor,
      coalesce((select sum(amount_minor) from public.social_creator_payouts p where p.creator_id=${user.id}::uuid and p.status in ('requested','approved','paid')),0)::bigint as committed_payout_minor
      from public.social_creator_revenue where creator_id=${user.id}::uuid`;
    const history=await db`select id,source,creator_share_minor,currency,status,created_at
      from public.social_creator_revenue where creator_id=${user.id}::uuid
      order by created_at desc limit 20`;
    const bankRows=await db`select account_name,bank_name,account_last4,updated_at from public.social_creator_payout_recipients where creator_id=${user.id}::uuid limit 1`;
    const payoutRows=await db`select id,amount_minor,currency,status,payout_reference,requested_at,processed_at,admin_note
      from public.social_creator_payouts where creator_id=${user.id}::uuid order by requested_at desc limit 20`;
    const followerCount=Number(rows[0].followers||0);
    const earned=Math.max(0,Number(revenue[0].earned_minor||0)-Number(revenue[0].reversed_minor||0));
    const committed=Number(revenue[0].committed_payout_minor||0);
    return send(res,200,{followers:followerCount,threshold:100000,eligible:followerCount>=100000,application:rows[0].status?{status:rows[0].status,revenue_share_percent:Number(rows[0].revenue_share_percent),applied_at:rows[0].applied_at,review_note:rows[0].review_note}:null,revenue_share_percent:50,earnings:{earned_minor:earned,committed_payout_minor:committed,available_minor:Math.max(0,earned-committed),currency:"NGN"},history,payouts:payoutRows,bank_account:bankRows[0]||null,payouts_enabled:true});
  }
  if(req.method==="POST"){
    const action=clean(req.body&&req.body.action,24);
    if(action==="request_payout"){
      const amount=Number(req.body&&req.body.amount_minor);
      if(!Number.isSafeInteger(amount)||amount<100000)return send(res,400,{error:"The minimum withdrawal is ₦1,000.00."});
      const reference="yscmt_"+randomUUID().replace(/-/g,"");
      try{
        const rows=await db`with creator_lock as (
          select a.user_id from public.social_creator_applications a
          where a.user_id=${user.id}::uuid and a.status='approved'
          for update
        ), recipient as (
          select r.creator_id from public.social_creator_payout_recipients r
          join creator_lock l on l.user_id=r.creator_id
        ), balance as (
          select coalesce(sum(creator_share_minor) filter(where status='confirmed'),0)
            -coalesce(sum(creator_share_minor) filter(where status='reversed'),0) as earned
          from public.social_creator_revenue where creator_id=${user.id}::uuid
        ), committed as (
          select coalesce(sum(amount_minor),0) as reserved from public.social_creator_payouts
          where creator_id=${user.id}::uuid and status in ('requested','approved','paid')
        )
        insert into public.social_creator_payouts(creator_id,amount_minor,currency,status,payout_reference)
        select ${user.id}::uuid,${amount},'NGN','requested',${reference}
        from creator_lock,recipient,balance,committed
        where balance.earned-committed.reserved>=${amount}
        returning id,amount_minor,currency,status,payout_reference,requested_at`;
        if(!rows.length){
          const state=await db`select a.status as application_status,
            exists(select 1 from public.social_creator_payout_recipients r where r.creator_id=${user.id}::uuid) as has_bank,
            coalesce((select sum(creator_share_minor) filter(where status='confirmed') from public.social_creator_revenue where creator_id=${user.id}::uuid),0)
            -coalesce((select sum(creator_share_minor) filter(where status='reversed') from public.social_creator_revenue where creator_id=${user.id}::uuid),0)
            -coalesce((select sum(amount_minor) from public.social_creator_payouts where creator_id=${user.id}::uuid and status in ('requested','approved','paid')),0) as available
            from public.social_creator_applications a where a.user_id=${user.id}::uuid limit 1`;
          if(!state.length||state[0].application_status!=="approved")return send(res,403,{error:"Your creator application must be approved before requesting a withdrawal."});
          if(!state[0].has_bank)return send(res,409,{error:"Save and verify your Nigerian bank account before requesting a withdrawal."});
          return send(res,409,{error:"Your available balance is not enough for this withdrawal.",available_minor:Number(state[0].available||0)});
        }
        return send(res,201,{payout:rows[0],message:"Withdrawal request submitted. YSCMT Admin must review it before payment."});
      }catch(error){console.error("[YSCMT creator payout request]",error&&error.message?error.message:"Request failed");return send(res,503,{error:"Could not submit your withdrawal request. Please try again."});}
    }
    if(action==="resolve_bank"){
      const account=clean(req.body&&req.body.account_number,10),bankCode=clean(req.body&&req.body.bank_code,12);
      if(!/^\d{10}$/.test(account)||!bankCode)return send(res,400,{error:"Enter a valid 10-digit Nigerian account number and choose a bank."});
      try{
        const resolved=await paystackApi("/bank/resolve?account_number="+encodeURIComponent(account)+"&bank_code="+encodeURIComponent(bankCode));
        if(!resolved||!resolved.account_name||String(resolved.account_number||"")!==account)return send(res,422,{error:"Paystack could not verify this bank account."});
        return send(res,200,{account_name:String(resolved.account_name),account_last4:account.slice(-4)});
      }catch(error){return send(res,422,{error:error.message||"Could not verify this bank account."});}
    }
    if(action==="save_bank"){
      const account=clean(req.body&&req.body.account_number,10),bankCode=clean(req.body&&req.body.bank_code,12);
      const confirmedName=clean(req.body&&req.body.confirmed_account_name,120);
      if(!/^\d{10}$/.test(account)||!bankCode||!confirmedName)return send(res,400,{error:"Verify the bank account and confirm its registered name first."});
      try{
        const resolved=await paystackApi("/bank/resolve?account_number="+encodeURIComponent(account)+"&bank_code="+encodeURIComponent(bankCode));
        if(!resolved||String(resolved.account_number||"")!==account||normalizedAccountName(resolved.account_name)!==normalizedAccountName(confirmedName))
          return send(res,409,{error:"The verified account name changed. Please verify the account again."});
        const recipient=await paystackApi("/transferrecipient",{method:"POST",body:JSON.stringify({
          type:"nuban",name:String(resolved.account_name),email:String(user.email||""),account_number:account,bank_code:bankCode,currency:"NGN"
        })});
        if(!recipient||!recipient.recipient_code||!recipient.details)return send(res,502,{error:"Paystack did not return a valid transfer recipient."});
        const bankName=clean(recipient.details.bank_name,120)||"Nigerian bank";
        const rows=await db`insert into public.social_creator_payout_recipients(creator_id,recipient_code,account_name,bank_name,bank_code,account_last4)
          values(${user.id}::uuid,${String(recipient.recipient_code)},${String(resolved.account_name)},${bankName},${bankCode},${account.slice(-4)})
          on conflict(creator_id) do update set recipient_code=excluded.recipient_code,account_name=excluded.account_name,bank_name=excluded.bank_name,bank_code=excluded.bank_code,account_last4=excluded.account_last4,updated_at=now()
          returning account_name,bank_name,account_last4,updated_at`;
        return send(res,200,{bank_account:rows[0],saved:true});
      }catch(error){console.error("[YSCMT creator bank setup]",error&&error.message?error.message:"Bank setup failed");return send(res,503,{error:"Could not securely save this payout account. Please try again."});}
    }
    const followers=await db`select count(*)::bigint as total from public.social_follows f join social_auth."user" u on u.id=f.follower_id where f.followed_id=${user.id}::uuid and u."emailVerified"=true`;
    const count=Number(followers[0].total||0);
    if(count<100000)return send(res,403,{error:"You need at least 100,000 verified followers to apply.",followers:count,threshold:100000});
    const inserted=await db`insert into public.social_creator_applications(user_id,follower_count_at_application,status,revenue_share_percent)
      values(${user.id}::uuid,${count},'pending',50.00)
      on conflict(user_id) do update set follower_count_at_application=excluded.follower_count_at_application,status='pending',applied_at=now(),reviewed_at=null,review_note=null
      where public.social_creator_applications.status='rejected'
      returning status,follower_count_at_application,revenue_share_percent,applied_at`;
    if(inserted.length)return send(res,201,{submitted:true,application:inserted[0]});
    const existing=await db`select status,follower_count_at_application,revenue_share_percent,applied_at from public.social_creator_applications where user_id=${user.id}::uuid`;
    return send(res,200,{submitted:false,application:existing[0]||null});
  }
  res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}

async function creatorMonetizationAdmin(req,res) {
  const session=await sessionFor(req);
  const adminEmail=String(session&&session.user&&session.user.email||"").toLowerCase();
  if(!session||!session.user||session.user.emailVerified!==true)return send(res,401,{error:"Sign in with the verified YSCMT admin account."});
  if(adminEmail!=="yscmtenterprise@gmail.com")return send(res,403,{error:"YSCMT admin access required."});
  const db=sql();
  if(req.method==="GET"){
    const rows=await db`select a.user_id,u.name,u.email,a.follower_count_at_application,a.status,a.revenue_share_percent,a.applied_at,a.reviewed_at,a.review_note,
      (select count(*)::bigint from public.social_follows f join social_auth."user" fu on fu.id=f.follower_id where f.followed_id=a.user_id and fu."emailVerified"=true) as current_verified_followers
      from public.social_creator_applications a join social_auth."user" u on u.id=a.user_id order by a.applied_at desc limit 100`;
    const revenue=await db`select r.id,r.creator_id,u.name as creator_name,u.email as creator_email,r.source,r.source_reference,r.gross_amount_minor,r.creator_share_minor,r.currency,r.status,r.created_at
      from public.social_creator_revenue r join social_auth."user" u on u.id=r.creator_id
      order by r.created_at desc limit 100`;
    const payouts=await db`select p.id,p.creator_id,u.name as creator_name,u.email as creator_email,p.amount_minor,p.currency,p.status,p.payout_reference,p.requested_at,p.processed_at,p.admin_note,p.transfer_code,p.transfer_id,p.transfer_status,p.transfer_initiated_at,p.transfer_updated_at,p.transfer_failure_reason,r.bank_name,r.account_name,r.account_last4
      from public.social_creator_payouts p join social_auth."user" u on u.id=p.creator_id
      left join public.social_creator_payout_recipients r on r.creator_id=p.creator_id
      order by p.requested_at desc limit 100`;
    return send(res,200,{applications:rows,revenue,payouts});
  }
  if(req.method==="POST"){
    const body=req.body||{},action=clean(body.action,24);
    if(action==="initiate_payout"){
      const payoutId=clean(body.payout_id,36);
      if(!/^[0-9a-f-]{36}$/i.test(payoutId))return send(res,400,{error:"Invalid payout request."});
      if(process.env.VERCEL_ENV!=="production")return send(res,403,{error:"Creator transfers are available only on the production website."});
      const secret=process.env.PAYSTACK_SECRET_KEY||"";
      if(!secret.startsWith("sk_live_"))return send(res,503,{error:"Live Paystack transfer credentials are not configured."});
      let claimed;
      try{
        claimed=await db`update public.social_creator_payouts p
          set transfer_status='initiating',transfer_initiated_at=now(),transfer_updated_at=now(),transfer_failure_reason=null
          from public.social_creator_payout_recipients r,public.social_creator_applications a
          where p.id=${payoutId}::uuid
            and p.creator_id=r.creator_id and p.creator_id=a.user_id
            and p.status='approved' and p.currency='NGN' and p.amount_minor>=100000
            and p.payout_reference ~ '^[a-zA-Z0-9_-]{16,50}$'
            and p.transfer_initiated_at is null and p.transfer_status is null
            and r.recipient_code<>'' and a.status='approved'
          returning p.id,p.creator_id,p.amount_minor,p.currency,p.payout_reference,r.recipient_code`;
      }catch(error){
        console.error("[YSCMT creator transfer claim]",error&&error.message?error.message:"Could not reserve payout");
        return send(res,503,{error:"Could not safely reserve this payout for transfer."});
      }
      if(!claimed.length)return send(res,409,{error:"This payout is not eligible for transfer, or a transfer has already been started. Check its current status before retrying."});
      const payout=claimed[0];
      let transfer;
      try{
        transfer=await paystackApi("/transfer",{method:"POST",body:JSON.stringify({
          source:"balance",amount:Number(payout.amount_minor),recipient:String(payout.recipient_code),
          reference:String(payout.payout_reference),currency:"NGN",
          reason:"YSCMT creator earnings withdrawal"
        })});
      }catch(error){
        await db`update public.social_creator_payouts set transfer_status='initiation_unknown',
          transfer_updated_at=now(),transfer_failure_reason='Paystack response could not be confirmed; reconcile in Paystack before retrying.'
          where id=${payout.id}::uuid and transfer_status='initiating'`;
        console.error("[YSCMT creator transfer initiation]",error&&error.message?error.message:"Paystack initiation result unknown");
        return send(res,502,{error:"Paystack did not return a confirmed response. This payout is locked against duplicate transfers; reconcile its reference in Paystack before any retry."});
      }
      const responseReference=clean(transfer&&transfer.reference,50);
      const transferCode=clean(transfer&&transfer.transfer_code,80);
      const transferId=Number(transfer&&transfer.id);
      const transferStatus=clean(transfer&&transfer.status,24).toLowerCase();
      const domain=clean(transfer&&transfer.domain,12).toLowerCase();
      if(responseReference!==payout.payout_reference||Number(transfer&&transfer.amount)!==Number(payout.amount_minor)||
         clean(transfer&&transfer.currency,3).toUpperCase()!=="NGN"||clean(transfer&&transfer.source,20)!=="balance"||
         domain!=="live"||!/^TRF_[A-Za-z0-9]+$/.test(transferCode)||
         !Number.isSafeInteger(transferId)||transferId<1||!["pending","otp","success"].includes(transferStatus)){
        await db`update public.social_creator_payouts set transfer_status='initiation_unknown',
          transfer_code=${/^TRF_[A-Za-z0-9]+$/.test(transferCode)?transferCode:null},
          transfer_id=${Number.isSafeInteger(transferId)&&transferId>0?transferId:null},
          transfer_updated_at=now(),transfer_failure_reason='Paystack response did not match the reserved payout; manual reconciliation required.'
          where id=${payout.id}::uuid and transfer_status='initiating'`;
        return send(res,502,{error:"Paystack returned details that did not match this payout. The request is locked for manual reconciliation; do not retry it."});
      }
      const saved=await db`update public.social_creator_payouts set transfer_code=${transferCode},
        transfer_id=${transferId},transfer_status=${transferStatus},transfer_updated_at=now()
        where id=${payout.id}::uuid and transfer_status='initiating' and payout_reference=${responseReference}
        returning id,status,amount_minor,currency,payout_reference,transfer_code,transfer_id,transfer_status`;
      if(!saved.length)return send(res,409,{error:"Transfer was sent to Paystack but its result could not be saved. Reconcile the reference in Paystack; do not retry."});
      return send(res,200,{payout:saved[0],message:transferStatus==="otp"?"Paystack requires the business OTP before processing. Enter the OTP to finalize this transfer.":"Transfer request accepted by Paystack. Final payment will be confirmed by the Paystack webhook."});
    }
    if(action==="finalize_payout"){
      const payoutId=clean(body.payout_id,36),otp=clean(body.otp,8);
      if(!/^[0-9a-f-]{36}$/i.test(payoutId)||!/^\d{4,8}$/.test(otp))return send(res,400,{error:"Enter the valid Paystack OTP for this payout."});
      const rows=await db`select id,payout_reference,amount_minor,transfer_code,transfer_id
        from public.social_creator_payouts
        where id=${payoutId}::uuid and status='approved' and currency='NGN'
          and transfer_status='otp' and transfer_initiated_at is not null
          and transfer_code ~ '^TRF_[A-Za-z0-9]+$'
        limit 1`;
      if(!rows.length)return send(res,409,{error:"This payout is not waiting for an OTP."});
      const payout=rows[0];
      let transfer;
      try{
        transfer=await paystackApi("/transfer/finalize_transfer",{method:"POST",body:JSON.stringify({transfer_code:payout.transfer_code,otp})});
      }catch(error){
        console.error("[YSCMT creator transfer OTP]",error&&error.message?error.message:"OTP finalization failed");
        return send(res,422,{error:"Paystack could not finalize this transfer. Check the OTP and try again if it has not expired."});
      }
      const responseReference=clean(transfer&&transfer.reference,50),status=clean(transfer&&transfer.status,24).toLowerCase();
      const transferId=Number(transfer&&transfer.id);
      if(responseReference!==payout.payout_reference||Number(transfer&&transfer.amount)!==Number(payout.amount_minor)||
         clean(transfer&&transfer.currency,3).toUpperCase()!=="NGN"||clean(transfer&&transfer.domain,12).toLowerCase()!=="live"||
         !["pending","success"].includes(status)||!Number.isSafeInteger(transferId)||transferId<1||
         clean(transfer&&transfer.transfer_code,80)!==payout.transfer_code){
        return send(res,502,{error:"Paystack's OTP response did not match this payout. Check the transfer in Paystack before proceeding."});
      }
      const saved=await db`update public.social_creator_payouts set transfer_id=${transferId},
        transfer_status=${status},transfer_updated_at=now()
        where id=${payout.id}::uuid and transfer_status='otp' and transfer_code=${payout.transfer_code}
        returning id,status,amount_minor,currency,payout_reference,transfer_code,transfer_id,transfer_status`;
      if(!saved.length)return send(res,409,{error:"The transfer was finalized but its state changed. Reconcile it in Paystack."});
      return send(res,200,{payout:saved[0],message:"OTP accepted. Paystack is processing the transfer; the webhook will confirm the final result."});
    }
    if(action==="review_payout"){
      const payoutId=clean(body.payout_id,36),decision=clean(body.status,16),note=clean(body.note,500);
      if(!/^[0-9a-f-]{36}$/i.test(payoutId)||!["approved","rejected"].includes(decision))return send(res,400,{error:"Invalid payout review request."});
      const rows=await db`update public.social_creator_payouts p set status=${decision},admin_note=${note||null},
        processed_at=case when ${decision}='rejected' then now() else null end
        where p.id=${payoutId}::uuid and p.status='requested'
          and p.currency='NGN' and p.amount_minor>=100000
          and p.payout_reference ~ '^[a-zA-Z0-9_-]{16,50}$'
          and exists(select 1 from public.social_creator_applications a where a.user_id=p.creator_id and a.status='approved')
          and exists(select 1 from public.social_creator_payout_recipients r where r.creator_id=p.creator_id and r.recipient_code<>'')
        returning p.id,p.creator_id,p.amount_minor,p.currency,p.status,p.payout_reference,p.requested_at,p.processed_at,p.admin_note`;
      if(!rows.length)return send(res,409,{error:"This payout is no longer pending or its creator is not approved."});
      return send(res,200,{payout:rows[0],message:decision==="approved"?"Payout approved for payment. No transfer has been sent yet.":"Payout request rejected."});
    }
    const creatorId=clean(body.creator_id,64);
    if(!/^[0-9a-f-]{36}$/i.test(creatorId))return send(res,400,{error:"A valid creator account ID is required."});
    if(action==="review"){
      const status=clean(body.status,16),note=clean(body.note,500);
      if(!["approved","rejected","suspended"].includes(status))return send(res,400,{error:"Invalid application decision."});
      const rows=await db`update public.social_creator_applications set status=${status},reviewed_at=now(),review_note=${note||null}
        where user_id=${creatorId}::uuid and status in ('pending','approved','rejected','suspended')
        returning user_id,status,reviewed_at,review_note`;
      if(!rows.length)return send(res,404,{error:"Creator application not found."});
      return send(res,200,{application:rows[0]});
    }
    if(action==="record_revenue"){
      const source=clean(body.source,20),reference=clean(body.source_reference,120),currency=clean(body.currency||"NGN",3).toUpperCase(),gross=Number(body.gross_amount_minor);
      if(!["advertising","sponsorship","other"].includes(source)||!reference||currency!=="NGN"||!Number.isSafeInteger(gross)||gross<1)return send(res,400,{error:"Provide a valid revenue source, unique reference and positive NGN amount in minor units."});
      const approved=await db`select 1 from public.social_creator_applications where user_id=${creatorId}::uuid and status='approved' limit 1`;
      if(!approved.length)return send(res,403,{error:"Only approved creators can receive monetization revenue."});
      const share=Math.floor(gross*0.5);
      const rows=await db`insert into public.social_creator_revenue(creator_id,source,source_reference,gross_amount_minor,creator_share_minor,currency,status)
        values(${creatorId}::uuid,${source},${reference},${gross},${share},${currency},'confirmed')
        returning id,creator_id,source,gross_amount_minor,creator_share_minor,currency,status,created_at`;
      return send(res,201,{revenue:rows[0]});
    }
    return send(res,400,{error:"Unknown admin action."});
  }
  res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}



            and p.transfer_initiated_at is null and p.transfer_status is null
            and r.recipient_code<>'' and a.status='approved'
          returning p.id,p.creator_id,p.amount_minor,p.currency,p.payout_reference,r.recipient_code`;
      }catch(error){
        console.error("[YSCMT creator transfer claim]",error&&error.message?error.message:"Could not reserve payout");
        return send(res,503,{error:"Could not safely reserve this payout for transfer."});
      }
      if(!claimed.length)return send(res,409,{error:"This payout is not eligible for transfer, or a transfer has already been started. Check its current status before retrying."});
      const payout=claimed[0];
      let transfer;
      try{
        transfer=await paystackApi("/transfer",{method:"POST",body:JSON.stringify({
          source:"balance",amount:Number(payout.amount_minor),recipient:String(payout.recipient_code),
          reference:String(payout.payout_reference),currency:"NGN",
          reason:"YSCMT creator earnings withdrawal"
        })});
      }catch(error){
        await db`update public.social_creator_payouts set transfer_status='initiation_unknown',
          transfer_updated_at=now(),transfer_failure_reason='Paystack response could not be confirmed; reconcile in Paystack before retrying.'
          where id=${payout.id}::uuid and transfer_status='initiating'`;
        console.error("[YSCMT creator transfer initiation]",error&&error.message?error.message:"Paystack initiation result unknown");
        return send(res,502,{error:"Paystack did not return a confirmed response. This payout is locked against duplicate transfers; reconcile its reference in Paystack before any retry."});
      }
      const responseReference=clean(transfer&&transfer.reference,50);
      const transferCode=clean(transfer&&transfer.transfer_code,80);
      const transferId=Number(transfer&&transfer.id);
      const transferStatus=clean(transfer&&transfer.status,24).toLowerCase();
      const domain=clean(transfer&&transfer.domain,12).toLowerCase();
      if(responseReference!==payout.payout_reference||Number(transfer&&transfer.amount)!==Number(payout.amount_minor)||
         clean(transfer&&transfer.currency,3).toUpperCase()!=="NGN"||clean(transfer&&transfer.source,20)!=="balance"||
         domain!=="live"||!/^TRF_[A-Za-z0-9]+$/.test(transferCode)||
         !Number.isSafeInteger(transferId)||transferId<1||!["pending","otp","success"].includes(transferStatus)){
        await db`update public.social_creator_payouts set transfer_status='initiation_unknown',
          transfer_code=${/^TRF_[A-Za-z0-9]+$/.test(transferCode)?transferCode:null},
          transfer_id=${Number.isSafeInteger(transferId)&&transferId>0?transferId:null},
          transfer_updated_at=now(),transfer_failure_reason='Paystack response did not match the reserved payout; manual reconciliation required.'
          where id=${payout.id}::uuid and transfer_status='initiating'`;
        return send(res,502,{error:"Paystack returned details that did not match this payout. The request is locked for manual reconciliation; do not retry it."});
      }
      const saved=await db`update public.social_creator_payouts set transfer_code=${transferCode},
        transfer_id=${transferId},transfer_status=${transferStatus},transfer_updated_at=now()
        where id=${payout.id}::uuid and transfer_status='initiating' and payout_reference=${responseReference}
        returning id,status,amount_minor,currency,payout_reference,transfer_code,transfer_id,transfer_status`;
      if(!saved.length)return send(res,409,{error:"Transfer was sent to Paystack but its result could not be saved. Reconcile the reference in Paystack; do not retry."});
      return send(res,200,{payout:saved[0],message:transferStatus==="otp"?"Paystack requires the business OTP before processing. Enter the OTP to finalize this transfer.":"Transfer request accepted by Paystack. Final payment will be confirmed by the Paystack webhook."});
    }
    if(action==="finalize_payout"){
      const payoutId=clean(body.payout_id,36),otp=clean(body.otp,8);
      if(!/^[0-9a-f-]{36}$/i.test(payoutId)||!/^\d{4,8}$/.test(otp))return send(res,400,{error:"Enter the valid Paystack OTP for this payout."});
      const rows=await db`select id,payout_reference,amount_minor,transfer_code,transfer_id
        from public.social_creator_payouts
        where id=${payoutId}::uuid and status='approved' and currency='NGN'
          and transfer_status='otp' and transfer_initiated_at is not null
          and transfer_code ~ '^TRF_[A-Za-z0-9]+
      const payoutId=clean(body.payout_id,36),decision=clean(body.status,16),note=clean(body.note,500);
      if(!/^[0-9a-f-]{36}$/i.test(payoutId)||!["approved","rejected"].includes(decision))return send(res,400,{error:"Invalid payout review request."});
      const rows=await db`update public.social_creator_payouts p set status=${decision},admin_note=${note||null},
        processed_at=case when ${decision}='rejected' then now() else null end
        where p.id=${payoutId}::uuid and p.status='requested'
          and p.currency='NGN' and p.amount_minor>=100000
          and p.payout_reference ~ '^[a-zA-Z0-9_-]{16,50}$'
          and exists(select 1 from public.social_creator_applications a where a.user_id=p.creator_id and a.status='approved')
          and exists(select 1 from public.social_creator_payout_recipients r where r.creator_id=p.creator_id and r.recipient_code<>'')
        returning p.id,p.creator_id,p.amount_minor,p.currency,p.status,p.payout_reference,p.requested_at,p.processed_at,p.admin_note`;
      if(!rows.length)return send(res,409,{error:"This payout is no longer pending or its creator is not approved."});
      return send(res,200,{payout:rows[0],message:decision==="approved"?"Payout approved for payment. No transfer has been sent yet.":"Payout request rejected."});
    }
    const creatorId=clean(body.creator_id,64);
    if(!/^[0-9a-f-]{36}$/i.test(creatorId))return send(res,400,{error:"A valid creator account ID is required."});
    if(action==="review"){
      const status=clean(body.status,16),note=clean(body.note,500);
      if(!["approved","rejected","suspended"].includes(status))return send(res,400,{error:"Invalid application decision."});
      const rows=await db`update public.social_creator_applications set status=${status},reviewed_at=now(),review_note=${note||null}
        where user_id=${creatorId}::uuid and status in ('pending','approved','rejected','suspended')
        returning user_id,status,reviewed_at,review_note`;
      if(!rows.length)return send(res,404,{error:"Creator application not found."});
      return send(res,200,{application:rows[0]});
    }
    if(action==="record_revenue"){
      const source=clean(body.source,20),reference=clean(body.source_reference,120),currency=clean(body.currency||"NGN",3).toUpperCase(),gross=Number(body.gross_amount_minor);
      if(!["advertising","sponsorship","other"].includes(source)||!reference||currency!=="NGN"||!Number.isSafeInteger(gross)||gross<1)return send(res,400,{error:"Provide a valid revenue source, unique reference and positive NGN amount in minor units."});
      const approved=await db`select 1 from public.social_creator_applications where user_id=${creatorId}::uuid and status='approved' limit 1`;
      if(!approved.length)return send(res,403,{error:"Only approved creators can receive monetization revenue."});
      const share=Math.floor(gross*0.5);
      const rows=await db`insert into public.social_creator_revenue(creator_id,source,source_reference,gross_amount_minor,creator_share_minor,currency,status)
        values(${creatorId}::uuid,${source},${reference},${gross},${share},${currency},'confirmed')
        returning id,creator_id,source,gross_amount_minor,creator_share_minor,currency,status,created_at`;
      return send(res,201,{revenue:rows[0]});
    }
    return send(res,400,{error:"Unknown admin action."});
  }
  res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}



        limit 1`;
      if(!rows.length)return send(res,409,{error:"This payout is not waiting for an OTP."});
      const payout=rows[0];
      let transfer;
      try{
        transfer=await paystackApi("/transfer/finalize_transfer",{method:"POST",body:JSON.stringify({transfer_code:payout.transfer_code,otp})});
      }catch(error){
        console.error("[YSCMT creator transfer OTP]",error&&error.message?error.message:"OTP finalization failed");
        return send(res,422,{error:"Paystack could not finalize this transfer. Check the OTP and try again if it has not expired."});
      }
      const responseReference=clean(transfer&&transfer.reference,50),status=clean(transfer&&transfer.status,24).toLowerCase();
      const transferId=Number(transfer&&transfer.id);
      if(responseReference!==payout.payout_reference||Number(transfer&&transfer.amount)!==Number(payout.amount_minor)||
         clean(transfer&&transfer.currency,3).toUpperCase()!=="NGN"||clean(transfer&&transfer.domain,12).toLowerCase()!=="live"||
         !["pending","success"].includes(status)||!Number.isSafeInteger(transferId)||transferId<1||
         clean(transfer&&transfer.transfer_code,80)!==payout.transfer_code){
        return send(res,502,{error:"Paystack's OTP response did not match this payout. Check the transfer in Paystack before proceeding."});
      }
      const saved=await db`update public.social_creator_payouts set transfer_id=${transferId},
        transfer_status=${status},transfer_updated_at=now()
        where id=${payout.id}::uuid and transfer_status='otp' and transfer_code=${payout.transfer_code}
        returning id,status,amount_minor,currency,payout_reference,transfer_code,transfer_id,transfer_status`;
      if(!saved.length)return send(res,409,{error:"The transfer was finalized but its state changed. Reconcile it in Paystack."});
      return send(res,200,{payout:saved[0],message:"OTP accepted. Paystack is processing the transfer; the webhook will confirm the final result."});
    }
    if(action==="review_payout"){
      const payoutId=clean(body.payout_id,36),decision=clean(body.status,16),note=clean(body.note,500);
      if(!/^[0-9a-f-]{36}$/i.test(payoutId)||!["approved","rejected"].includes(decision))return send(res,400,{error:"Invalid payout review request."});
      const rows=await db`update public.social_creator_payouts p set status=${decision},admin_note=${note||null},
        processed_at=case when ${decision}='rejected' then now() else null end
        where p.id=${payoutId}::uuid and p.status='requested'
          and p.currency='NGN' and p.amount_minor>=100000
          and p.payout_reference ~ '^[a-zA-Z0-9_-]{16,50}$'
          and exists(select 1 from public.social_creator_applications a where a.user_id=p.creator_id and a.status='approved')
          and exists(select 1 from public.social_creator_payout_recipients r where r.creator_id=p.creator_id and r.recipient_code<>'')
        returning p.id,p.creator_id,p.amount_minor,p.currency,p.status,p.payout_reference,p.requested_at,p.processed_at,p.admin_note`;
      if(!rows.length)return send(res,409,{error:"This payout is no longer pending or its creator is not approved."});
      return send(res,200,{payout:rows[0],message:decision==="approved"?"Payout approved for payment. No transfer has been sent yet.":"Payout request rejected."});
    }
    const creatorId=clean(body.creator_id,64);
    if(!/^[0-9a-f-]{36}$/i.test(creatorId))return send(res,400,{error:"A valid creator account ID is required."});
    if(action==="review"){
      const status=clean(body.status,16),note=clean(body.note,500);
      if(!["approved","rejected","suspended"].includes(status))return send(res,400,{error:"Invalid application decision."});
      const rows=await db`update public.social_creator_applications set status=${status},reviewed_at=now(),review_note=${note||null}
        where user_id=${creatorId}::uuid and status in ('pending','approved','rejected','suspended')
        returning user_id,status,reviewed_at,review_note`;
      if(!rows.length)return send(res,404,{error:"Creator application not found."});
      return send(res,200,{application:rows[0]});
    }
    if(action==="record_revenue"){
      const source=clean(body.source,20),reference=clean(body.source_reference,120),currency=clean(body.currency||"NGN",3).toUpperCase(),gross=Number(body.gross_amount_minor);
      if(!["advertising","sponsorship","other"].includes(source)||!reference||currency!=="NGN"||!Number.isSafeInteger(gross)||gross<1)return send(res,400,{error:"Provide a valid revenue source, unique reference and positive NGN amount in minor units."});
      const approved=await db`select 1 from public.social_creator_applications where user_id=${creatorId}::uuid and status='approved' limit 1`;
      if(!approved.length)return send(res,403,{error:"Only approved creators can receive monetization revenue."});
      const share=Math.floor(gross*0.5);
      const rows=await db`insert into public.social_creator_revenue(creator_id,source,source_reference,gross_amount_minor,creator_share_minor,currency,status)
        values(${creatorId}::uuid,${source},${reference},${gross},${share},${currency},'confirmed')
        returning id,creator_id,source,gross_amount_minor,creator_share_minor,currency,status,created_at`;
      return send(res,201,{revenue:rows[0]});
    }
    return send(res,400,{error:"Unknown admin action."});
  }
  res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}


async function paystackTransferWebhook(req,res) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const raw=req._yscmtRawBody;
  if(!Buffer.isBuffer(raw)||!raw.length)return send(res,400,{error:"Invalid webhook body."});
  const modern=String(req.headers["paystack-signature"]||"");
  const legacy=String(req.headers["x-paystack-signature"]||"");
  let verified=false;
  const signingSecret=process.env.PAYSTACK_WEBHOOK_SECRET||"";
  if(modern&&signingSecret.startsWith("whsec_")){
    const parts=modern.split(",").map(part=>part.trim());
    const timestamp=parts.find(part=>part.startsWith("t="))?.slice(2)||"";
    const seconds=Number(timestamp);
    const signatures=parts.filter(part=>part.startsWith("v1=")).map(part=>part.slice(3).split(":").pop());
    if(/^\d+$/.test(timestamp)&&Number.isSafeInteger(seconds)&&Math.abs(Date.now()/1000-seconds)<=300){
      const expected=createHmac("sha512",signingSecret).update(timestamp+".").update(raw).digest();
      verified=signatures.some(value=>{
        if(!/^[a-f0-9]{128}$/i.test(value))return false;
        const candidate=Buffer.from(value,"hex");
        return candidate.length===expected.length&&timingSafeEqual(candidate,expected);
      });
    }
  }else if(legacy){
    const secret=process.env.PAYSTACK_SECRET_KEY||"";
    if((secret.startsWith("sk_live_")||secret.startsWith("sk_test_"))&&/^[a-f0-9]{128}$/i.test(legacy)){
      const expected=createHmac("sha512",secret).update(raw).digest();
      const candidate=Buffer.from(legacy,"hex");
      verified=candidate.length===expected.length&&timingSafeEqual(candidate,expected);
    }
  }
  if(!verified)return send(res,401,{error:"Invalid Paystack webhook signature."});
  let event;
  try{event=JSON.parse(raw.toString("utf8"));}catch{return send(res,400,{error:"Invalid webhook JSON."});}
  const eventType=clean(event&&event.event,40);
  if(!["transfer.success","transfer.failed","transfer.reversed"].includes(eventType))return send(res,200,{received:true});
  const data=event&&event.data&&typeof event.data==="object"?event.data:{};
  const reference=clean(data.reference,50),transferCode=clean(data.transfer_code,80);
  const amount=Number(data.amount),transferId=Number(data.id);
  const currency=clean(data.currency,3).toUpperCase();
  if(data.domain!=="live"||data.source!=="balance"||currency!=="NGN"||
     !/^[a-z0-9_-]{16,50}$/i.test(reference)||!Number.isSafeInteger(amount)||amount<1||
     !/^TRF_[A-Za-z0-9]+$/.test(transferCode)||!Number.isSafeInteger(transferId)||transferId<1){
    return send(res,400,{error:"Paystack transfer event could not be verified."});
  }
  const expectedStatus=eventType==="transfer.success"?"success":eventType==="transfer.failed"?"failed":"reversed";
  if(clean(data.status,20).toLowerCase()!==expectedStatus)return send(res,400,{error:"Paystack transfer status did not match the event."});
  try{
    const db=sql();
    const failure=eventType==="transfer.failed"?clean(data.failures&&data.failures.message||data.reason||"Transfer failed",300):null;
    await db`with received as (
      insert into public.social_creator_transfer_events(event_key,event_type,payout_reference,transfer_id,transfer_code,amount_minor,currency)
      values(${eventType+":"+transferId},${eventType},${reference},${transferId},${transferCode},${amount},'NGN')
      on conflict(event_key) do nothing returning event_key
    )
    update public.social_creator_payouts p set
      status=case when ${eventType}='transfer.success' then 'paid' when ${eventType}='transfer.reversed' then 'cancelled' else p.status end,
      processed_at=case when ${eventType} in ('transfer.success','transfer.reversed') then coalesce(p.processed_at,now()) else p.processed_at end,
      transfer_code=coalesce(p.transfer_code,${transferCode}),
      transfer_id=coalesce(p.transfer_id,${transferId}),
      transfer_status=${expectedStatus},
      transfer_updated_at=now(),
      transfer_failure_reason=${failure}
    from received
    where p.payout_reference=${reference}
      and p.amount_minor=${amount}
      and p.currency='NGN'
      and p.transfer_initiated_at is not null
      and (p.transfer_code is null or p.transfer_code=${transferCode})
      and (p.transfer_id is null or p.transfer_id=${transferId})
    returning p.id`;
    return send(res,200,{received:true});
  }catch(error){
    console.error("[YSCMT Paystack transfer webhook]",error&&error.message?error.message:"Webhook processing failed");
    return send(res,503,{error:"Webhook processing is temporarily unavailable."});
  }
}

async function paystackTransferApproval(req,res,expectedDomain) {
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  const body=req.body&&typeof req.body==="object"&&!Array.isArray(req.body)?req.body:{};
  const reference=clean(body.reference,50);
  const amount=Number(body.amount);
  const currency=clean(body.currency,3).toUpperCase();
  const source=clean(body.source,20);
  const domain=clean(body.domain,20).toLowerCase();
  if(!/^[a-z0-9_-]{16,50}$/i.test(reference)||!Number.isSafeInteger(amount)||amount<1||
     currency!=="NGN"||source!=="balance"||domain!==expectedDomain){
    return send(res,400,{error:"Transfer request could not be verified."});
  }
  try{
    const db=sql();
    const approved=await db`select p.id from public.social_creator_payouts p
      join public.social_creator_payout_recipients r on r.creator_id=p.creator_id
      join public.social_creator_applications a on a.user_id=p.creator_id
      where p.payout_reference=${reference}
        and p.amount_minor=${amount}
        and p.currency='NGN'
        and p.status='approved'
        and p.amount_minor>=100000
        and r.recipient_code<>''
        and a.status='approved'
      limit 1`;
    if(!approved.length)return send(res,400,{error:"Transfer request is not an approved YSCMT creator payout."});
    return send(res,200,{approved:true});
  }catch(error){
    console.error("[YSCMT Paystack transfer approval]",error&&error.message?error.message:"Approval check failed");
    return send(res,400,{error:"Transfer request could not be verified."});
  }
}

async function handler(req,res,action) {
  try {
    if(action==="auth")return await authHandler(req,res);
    if(action==="feed")return await feed(req,res);
    if(action==="media-presign")return await mediaPresign(req,res);
    if(action==="media-profile")return await mediaProfile(req,res);
    if(action==="stories")return await stories(req,res);
    if(action==="story-view")return await storyView(req,res);
    if(action==="story-cleanup")return await cleanupExpiredStories(req,res);
    if(action==="me")return await me(req,res);
    if(action==="profile")return await profile(req,res);
    if(action==="posts")return await createPost(req,res);
    if(action==="react")return await react(req,res);
    if(action==="comments")return await comment(req,res);
    if(action==="follow")return await follow(req,res);
    if(action==="connections")return await connections(req,res);
    if(action==="report")return await report(req,res);
    if(action==="block")return await block(req,res);
    if(action==="friends")return await friends(req,res);
    if(action==="discover")return await discover(req,res);
    if(action==="notification-preferences")return await notificationPreferences(req,res);
    if(action==="sessions")return await sessions(req,res);
    if(action==="security-events")return await securityEvents(req,res);
    if(action==="notifications")return await notifications(req,res);
    if(action==="creator-monetization")return await creatorMonetization(req,res);
    if(action==="creator-monetization-admin")return await creatorMonetizationAdmin(req,res);
    if(action==="paystack-transfer-webhook")return await paystackTransferWebhook(req,res);
    if(action==="paystack-approval-live")return await paystackTransferApproval(req,res,"live");
    if(action==="paystack-approval-test")return await paystackTransferApproval(req,res,"test");
    if(action==="messages")return await messages(req,res);
    return send(res,404,{error:"YSCMT route not found."});
  } catch(error) {
    console.error("[YSCMT]",error&&error.message?error.message:"Request failed");
    return send(res,503,{error:"YSCMT is temporarily unavailable."});
  }
}
module.exports={handler};

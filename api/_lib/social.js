const { neon } = require("@neondatabase/serverless");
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
    u.id as author_id,u.name as author_name,u.image as author_image,sp.username,
    (select count(*)::int from public.social_reactions r where r.post_id=p.id) as reaction_count,
    (select count(*)::int from public.social_comments c where c.post_id=p.id and c.status='published') as comment_count,
    case when ${user?user.id:null}::uuid is null then null else (select r.reaction from public.social_reactions r where r.post_id=p.id and r.user_id=${user?user.id:null}::uuid limit 1) end as my_reaction,
    case when ${user?user.id:null}::uuid is null then false else exists(select 1 from public.social_follows f where f.follower_id=${user?user.id:null}::uuid and f.followed_id=p.user_id) end as is_following
    from public.social_posts p join social_auth."user" u on u.id=p.user_id
    join public.social_profiles sp on sp.user_id=u.id
    where p.status='published' and p.visibility='public'
      and not exists (select 1 from public.social_blocks b where
        (b.blocker_id=p.user_id and b.blocked_id=${user?user.id:"00000000-0000-0000-0000-000000000000"}::uuid)
        or (b.blocker_id=${user?user.id:"00000000-0000-0000-0000-000000000000"}::uuid and b.blocked_id=p.user_id))
    order by p.created_at desc limit 40`;
  return send(res,200,{posts:rows});
}
async function me(req,res) {
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const user=await requireUser(req,res);if(!user)return;
  const profile=await ensureProfile(user);
  return send(res,200,{user:{id:user.id,name:user.name,email:user.email,image:user.image||null},profile});
}
async function profile(req,res) {
  const db=sql();
  if(req.method==="GET" && typeof req.query.username==="string") {
    const username=clean(req.query.username,24).toLowerCase();
    if(!/^[a-z0-9_]{3,24}$/.test(username))return send(res,400,{error:"Invalid username."});
    const rows=await db`select u.id,u.name,u.image,sp.username,sp.bio,sp.created_at,
      (select count(*)::int from public.social_follows f where f.followed_id=u.id) as followers,
      (select count(*)::int from public.social_follows f where f.follower_id=u.id) as following
      from public.social_profiles sp join social_auth."user" u on u.id=sp.user_id
      where sp.username=${username} and u."emailVerified"=true limit 1`;
    if(!rows.length)return send(res,404,{error:"Profile not found."});
    return send(res,200,{profile:rows[0]});
  }
  if(req.method==="GET") {
    const user=await requireUser(req,res);if(!user)return;
    const p=await ensureProfile(user);
    const rows=await db`select sp.username,sp.bio,
      (select count(*)::int from public.social_follows f where f.followed_id=sp.user_id) as followers,
      (select count(*)::int from public.social_follows f where f.follower_id=sp.user_id) as following
      from public.social_profiles sp where sp.user_id=${user.id}::uuid`;
    return send(res,200,{profile:{...p,...rows[0]}});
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
  if(!body)return send(res,400,{error:"Write something before publishing."});
  const db=sql();
  const rows=await db`insert into public.social_posts(user_id,body,visibility)
    values(${user.id}::uuid,${body},${visibility}) returning id,body,visibility,created_at`;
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

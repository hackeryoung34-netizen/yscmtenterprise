const { getStudentSql } = require("./student-db");

function send(res,status,body){
  res.status(status);
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Pragma","no-cache");
  return res.send(JSON.stringify(body));
}
function clean(value,max){return typeof value==="string"?value.trim().slice(0,max):"";}
function validUuid(value){return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
function bodyObject(req){return req.body&&typeof req.body==="object"&&!Array.isArray(req.body)?req.body:null;}
async function authorize(req,res,deps){
  const auth=await deps.centralAdminAuth(req,deps.getRevenueSql());
  if(auth.error){send(res,auth.status,{error:auth.error});return null;}
  if(auth.role!=="super_admin"){send(res,403,{error:"Only the Super Admin can manage academic records, class sessions and attendance."});return null;}
  return auth;
}
async function courses(req,res,sql,actorId){
  const id=clean(req.query&&req.query.id,36);
  if(id){
    if(!validUuid(id))return send(res,400,{error:"A valid course ID is required."});
    if(req.method==="GET"){
      const rows=await sql`select id::text as id,course_code,title,description,status,created_at,updated_at from public.courses where id=${id}::uuid`;
      return rows[0]?send(res,200,{course:rows[0]}):send(res,404,{error:"Course not found."});
    }
    if(req.method!=="PATCH"){res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});}
    const body=bodyObject(req),allowed=new Set(["title","description","status"]);
    if(!body||!Object.keys(body).length||Object.keys(body).some(k=>!allowed.has(k)))return send(res,400,{error:"Provide supported course fields to update."});
    const title=body.title===undefined?null:clean(body.title,180);
    const description=body.description===undefined?null:clean(body.description,5000);
    const status=body.status===undefined?null:clean(body.status,20);
    if(body.title!==undefined&&title.length<2)return send(res,400,{error:"Course title must contain at least 2 characters."});
    if(body.status!==undefined&&!["draft","active","archived"].includes(status))return send(res,400,{error:"Invalid course status."});
    const rows=await sql`with updated as (
      update public.courses set
        title=case when ${body.title!==undefined} then ${title} else title end,
        description=case when ${body.description!==undefined} then ${description} else description end,
        status=case when ${body.status!==undefined} then ${status} else status end,
        updated_at=now()
      where id=${id}::uuid
      returning id,course_code,title,description,status,created_at,updated_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'course.updated','course',id,jsonb_build_object('changed_fields',${JSON.stringify(Object.keys(body))}::jsonb) from updated
      returning id
    ) select * from updated`;
    return rows[0]?send(res,200,{course:rows[0]}):send(res,404,{error:"Course not found."});
  }
  if(req.method==="GET"){
    const q=clean(req.query&&req.query.q,100),status=clean(req.query&&req.query.status,20);
    const limit=Math.max(1,Math.min(100,Number.parseInt(req.query&&req.query.limit,10)||50));
    if(status&&!["draft","active","archived"].includes(status))return send(res,400,{error:"Invalid course status."});
    const rows=await sql`select c.id::text as id,c.course_code,c.title,c.description,c.status,c.created_at,c.updated_at,
      (select count(*)::int from public.enrolments e where e.course_id=c.id) as enrolment_count
      from public.courses c
      where (${status||null}::text is null or c.status=${status||null})
        and (${q||null}::text is null or c.title ilike ('%'||${q||null}||'%') or c.course_code ilike ('%'||${q||null}||'%'))
      order by c.created_at desc,c.id desc limit ${limit}`;
    return send(res,200,{courses:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),allowed=new Set(["course_code","title","description","status"]);
  if(!body||Object.keys(body).some(k=>!allowed.has(k)))return send(res,400,{error:"A valid course object is required."});
  const code=clean(body.course_code,40).toUpperCase(),title=clean(body.title,180),description=clean(body.description,5000),status=body.status===undefined?"draft":clean(body.status,20);
  if(!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code))return send(res,400,{error:"Course code must be 2–40 letters, numbers, underscores or hyphens."});
  if(title.length<2)return send(res,400,{error:"Enter a course title."});
  if(!["draft","active","archived"].includes(status))return send(res,400,{error:"Invalid course status."});
  const rows=await sql`with created as (
    insert into public.courses(course_code,title,description,status) values(${code},${title},${description},${status})
    returning id,course_code,title,description,status,created_at,updated_at
  ), logged as (
    insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
    select ${actorId}::uuid,'course.created','course',id,jsonb_build_object('course_code',course_code) from created returning id
  ) select * from created`;
  return send(res,201,{course:rows[0]});
}
async function enrolments(req,res,sql,actorId){
  const id=clean(req.query&&req.query.id,36);
  if(id){
    if(!validUuid(id))return send(res,400,{error:"A valid enrolment ID is required."});
    if(req.method==="GET"){
      const rows=await sql`select e.id::text as id,e.student_id::text as student_id,e.course_id::text as course_id,e.attempt_number,e.status,e.enrolled_at,e.completed_at,s.student_number,s.full_name,c.course_code,c.title as course_title
        from public.enrolments e join public.students s on s.id=e.student_id join public.courses c on c.id=e.course_id where e.id=${id}::uuid`;
      return rows[0]?send(res,200,{enrolment:rows[0]}):send(res,404,{error:"Enrolment not found."});
    }
    if(req.method!=="PATCH"){res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});}
    const body=bodyObject(req);
    if(!body||Object.keys(body).length!==1||!Object.prototype.hasOwnProperty.call(body,"status"))return send(res,400,{error:"Only enrolment status can be updated."});
    const next=clean(body.status,20);
    if(!["pending","active","completed","withdrawn"].includes(next))return send(res,400,{error:"Invalid enrolment status."});
    const current=await sql`select status from public.enrolments where id=${id}::uuid`;
    if(!current[0])return send(res,404,{error:"Enrolment not found."});
    const transitions={pending:["active","completed","withdrawn"],active:["completed","withdrawn"],completed:[],withdrawn:[]};
    if(current[0].status!==next&&!transitions[current[0].status].includes(next))return send(res,409,{error:"This enrolment status cannot be reopened or changed. Create a new attempt if the student is repeating the course."});
    const rows=await sql`with updated as (
      update public.enrolments set status=${next},completed_at=case when ${next}='completed' then coalesce(completed_at,now()) else null end
      where id=${id}::uuid returning id,student_id,course_id,attempt_number,status,enrolled_at,completed_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'enrolment.status_updated','enrolment',id,jsonb_build_object('status',status,'attempt_number',attempt_number) from updated returning id
    ) select * from updated`;
    return send(res,200,{enrolment:rows[0]});
  }
  if(req.method==="GET"){
    const q=clean(req.query&&req.query.q,100),status=clean(req.query&&req.query.status,20),studentId=clean(req.query&&req.query.student_id,36),courseId=clean(req.query&&req.query.course_id,36);
    const limit=Math.max(1,Math.min(100,Number.parseInt(req.query&&req.query.limit,10)||50));
    if(status&&!["pending","active","completed","withdrawn"].includes(status))return send(res,400,{error:"Invalid enrolment status."});
    if(studentId&&!validUuid(studentId))return send(res,400,{error:"Invalid student ID."});
    if(courseId&&!validUuid(courseId))return send(res,400,{error:"Invalid course ID."});
    const rows=await sql`select e.id::text as id,e.student_id::text as student_id,e.course_id::text as course_id,e.attempt_number,e.status,e.enrolled_at,e.completed_at,
      s.student_number,s.full_name,c.course_code,c.title as course_title
      from public.enrolments e join public.students s on s.id=e.student_id join public.courses c on c.id=e.course_id
      where (${status||null}::text is null or e.status=${status||null})
        and (${studentId||null}::uuid is null or e.student_id=${studentId||null}::uuid)
        and (${courseId||null}::uuid is null or e.course_id=${courseId||null}::uuid)
        and (${q||null}::text is null or s.full_name ilike ('%'||${q||null}||'%') or s.student_number ilike ('%'||${q||null}||'%') or c.title ilike ('%'||${q||null}||'%'))
      order by e.enrolled_at desc,e.id desc limit ${limit}`;
    return send(res,200,{enrolments:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req);
  if(!body||Object.keys(body).some(k=>!["student_id","course_id","status"].includes(k)))return send(res,400,{error:"A valid enrolment object is required."});
  const studentId=body.student_id,courseId=body.course_id,status=body.status===undefined?"pending":clean(body.status,20);
  if(!validUuid(studentId)||!validUuid(courseId))return send(res,400,{error:"Select a valid student and course."});
  if(!["pending","active"].includes(status))return send(res,400,{error:"New enrolments must begin as pending or active."});
  const valid=await sql`select s.id from public.students s join public.courses c on c.id=${courseId}::uuid where s.id=${studentId}::uuid and s.status='active' and c.status='active'`;
  if(!valid[0])return send(res,409,{error:"The selected student or course is inactive, archived, or unavailable."});
  const rows=await sql`with created as (
    insert into public.enrolments(student_id,course_id,status) values(${studentId}::uuid,${courseId}::uuid,${status})
    returning id,student_id,course_id,attempt_number,status,enrolled_at,completed_at
  ), logged as (
    insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
    select ${actorId}::uuid,'enrolment.created','enrolment',id,jsonb_build_object('attempt_number',attempt_number,'status',status) from created returning id
  ) select * from created`;
  return send(res,201,{enrolment:rows[0]});
}

function validDateTime(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return false;
  return Number.isFinite(Date.parse(value));
}
async function sessions(req,res,sql,actorId){
  const id=clean(req.query&&req.query.id,36);
  if(id&&!validUuid(id))return send(res,400,{error:"A valid class session ID is required."});
  if(req.method==="GET"){
    const courseId=clean(req.query&&req.query.course_id,36);
    if(courseId&&!validUuid(courseId))return send(res,400,{error:"Invalid course ID."});
    const limit=Math.max(1,Math.min(100,Number.parseInt(req.query&&req.query.limit,10)||100));
    const rows=await sql\`select cs.id::text as id,cs.course_id::text as course_id,cs.title,cs.starts_at,cs.ends_at,cs.created_at,c.course_code,c.title as course_title,
      (select count(*)::int from public.attendance_records ar where ar.session_id=cs.id) as attendance_count
      from public.class_sessions cs join public.courses c on c.id=cs.course_id
      where (\${id||null}::uuid is null or cs.id=\${id||null}::uuid)
        and (\${courseId||null}::uuid is null or cs.course_id=\${courseId||null}::uuid)
      order by cs.starts_at desc limit \${limit}\`;
    return send(res,200,{sessions:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),allowed=new Set(["course_id","title","starts_at","ends_at"]);
  if(!body||Object.keys(body).some(k=>!allowed.has(k)))return send(res,400,{error:"A valid class session object is required."});
  const courseId=body.course_id,title=clean(body.title,180),startsAt=body.starts_at,endsAt=body.ends_at;
  if(!validUuid(courseId))return send(res,400,{error:"Select a valid course."});
  if(title.length<2)return send(res,400,{error:"Session title must contain at least 2 characters."});
  if(!validDateTime(startsAt)||!validDateTime(endsAt)||Date.parse(endsAt)<=Date.parse(startsAt))return send(res,400,{error:"Enter valid start and end times. The end must be after the start, with a timezone."});
  const rows=await sql\`with eligible as (
      select id from public.courses where id=\${courseId}::uuid and status='active'
    ), created as (
      insert into public.class_sessions(course_id,title,starts_at,ends_at)
      select id,\${title},\${startsAt}::timestamptz,\${endsAt}::timestamptz from eligible
      returning id,course_id,title,starts_at,ends_at,created_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select \${actorId}::uuid,'class_session.created','class_session',id,jsonb_build_object('course_id',course_id,'title',title,'starts_at',starts_at,'ends_at',ends_at) from created
      returning id
    ) select * from created\`;
  return rows[0]?send(res,201,{session:rows[0]}):send(res,409,{error:"The selected course is inactive or unavailable."});
}
async function attendance(req,res,sql,actorId){
  if(req.method==="GET"){
    const sessionId=clean(req.query&&req.query.session_id,36);
    if(!validUuid(sessionId))return send(res,400,{error:"Select a valid class session."});
    const rows=await sql\`select e.id::text as enrolment_id,s.id::text as student_id,s.student_number,s.full_name,
      ar.id::text as attendance_id,ar.status,ar.notes,ar.created_at as recorded_at
      from public.class_sessions cs
      join public.enrolments e on e.course_id=cs.course_id and e.status='active'
      join public.students s on s.id=e.student_id and s.status='active'
      left join public.attendance_records ar on ar.session_id=cs.id and ar.enrolment_id=e.id
      where cs.id=\${sessionId}::uuid
      order by s.full_name,s.student_number\`;
    return send(res,200,{attendance:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),allowed=new Set(["session_id","enrolment_id","status","notes"]);
  if(!body||Object.keys(body).some(k=>!allowed.has(k)))return send(res,400,{error:"A valid attendance record is required."});
  const sessionId=body.session_id,enrolmentId=body.enrolment_id,status=clean(body.status,20),notes=clean(body.notes,1000);
  if(!validUuid(sessionId)||!validUuid(enrolmentId))return send(res,400,{error:"Select a valid session and enrolment."});
  if(!["present","absent","late","excused"].includes(status))return send(res,400,{error:"Choose present, absent, late or excused."});
  const rows=await sql\`with eligible as (
      select cs.id as session_id,e.id as enrolment_id,cs.course_id
      from public.class_sessions cs
      join public.enrolments e on e.course_id=cs.course_id
      join public.students s on s.id=e.student_id
      where cs.id=\${sessionId}::uuid and e.id=\${enrolmentId}::uuid
        and e.status='active' and s.status='active'
    ), saved as (
      insert into public.attendance_records(session_id,enrolment_id,course_id,status,recorded_by,notes)
      select session_id,enrolment_id,course_id,\${status},\${actorId}::uuid,\${notes} from eligible
      on conflict(session_id,enrolment_id) do update set
        status=excluded.status,recorded_by=excluded.recorded_by,notes=excluded.notes
      returning id,session_id,enrolment_id,status,notes,created_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select \${actorId}::uuid,'attendance.recorded','attendance',id,jsonb_build_object('session_id',session_id,'enrolment_id',enrolment_id,'status',status) from saved
      returning id
    ) select * from saved\`;
  return rows[0]?send(res,200,{record:rows[0]}):send(res,409,{error:"Attendance can only be recorded for an active student enrolled in the session's course."});
}

async function handler(req,res,deps){
  try{
    const auth=await authorize(req,res,deps);if(!auth)return;
    const sql=getStudentSql(),route=clean(req.query&&req.query.route,40);
    if(route==="admin-student-courses")return await courses(req,res,sql,auth.user.id);
    if(route==="admin-student-enrolments")return await enrolments(req,res,sql,auth.user.id);
    if(route==="admin-student-sessions")return await sessions(req,res,sql,auth.user.id);
    if(route==="admin-student-attendance")return await attendance(req,res,sql,auth.user.id);
    return send(res,404,{error:"Unknown student management route."});
  }catch(error){
    if(error&&error.code==="STUDENT_DATABASE_NOT_CONFIGURED")return send(res,503,{error:"The dedicated Student Management database is not configured."});
    if(error&&error.code==="23505")return send(res,409,{error:"A conflicting course or enrolment record already exists."});
    if(error&&error.code==="23503")return send(res,409,{error:"The selected student or course does not exist."});
    return send(res,503,{error:"Student academic management is temporarily unavailable."});
  }
}
module.exports={handler};

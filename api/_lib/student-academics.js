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


const { randomBytes } = require("node:crypto");
async function assessments(req,res,sql,actorId){
  const id=clean(req.query&&req.query.id,36);
  if(id&&!validUuid(id))return send(res,400,{error:"Invalid assessment ID."});
  if(req.method==="GET"){
    const courseId=clean(req.query&&req.query.course_id,36);
    if(courseId&&!validUuid(courseId))return send(res,400,{error:"Invalid course ID."});
    const rows=await sql`select a.id::text as id,a.course_id::text as course_id,a.title,a.assessment_type,a.max_score,a.passing_score,a.max_attempts,a.time_limit_minutes,a.status,a.created_at,c.course_code,c.title as course_title,
      (select count(*)::int from public.assessment_questions q where q.assessment_id=a.id) as question_count,
      (select count(*)::int from public.assessment_results r where r.assessment_id=a.id) as result_count
      from public.assessments a join public.courses c on c.id=a.course_id
      where (${id||null}::uuid is null or a.id=${id||null}::uuid)
        and (${courseId||null}::uuid is null or a.course_id=${courseId||null}::uuid)
      order by a.created_at desc limit 100`;
    return send(res,200,{assessments:rows});
  }
  if(id){
    if(req.method!=="PATCH"){res.setHeader("Allow","GET, POST, PATCH");return send(res,405,{error:"Method not allowed."});}
    const body=bodyObject(req),status=clean(body&&body.status,20);
    if(!body||Object.keys(body).length!==1||!["published","closed"].includes(status))return send(res,400,{error:"Only publish or close is allowed."});
    const existing=await sql`select id,status,assessment_type from public.assessments where id=${id}::uuid`;
    if(!existing[0])return send(res,404,{error:"Assessment not found."});
    if(existing[0].status==="closed"||existing[0].status===status)return send(res,409,{error:"Assessment already closed or in requested state."});
    if(status==="published"&&existing[0].assessment_type==="quiz"){
      const valid=await sql`select count(*)::int as question_count,count(*) filter(where option_count<2 or correct_count<>1)::int as invalid_questions
        from (select q.id,count(o.id)::int as option_count,count(o.id) filter(where o.is_correct)::int as correct_count
          from public.assessment_questions q left join public.assessment_options o on o.question_id=q.id
          where q.assessment_id=${id}::uuid group by q.id) checked`;
      if(!valid[0]||valid[0].question_count<1||valid[0].invalid_questions>0)return send(res,409,{error:"Quiz needs questions with 2–6 options and exactly one correct answer each."});
    }
    const rows=await sql`with changed as (
      update public.assessments set status=${status} where id=${id}::uuid and status='draft'
      returning id,course_id,title,assessment_type,max_score,passing_score,max_attempts,time_limit_minutes,status,created_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'assessment.'||status,'assessment',id,jsonb_build_object('status',status) from changed returning id
    ) select * from changed`;
    return rows[0]?send(res,200,{assessment:rows[0]}):send(res,409,{error:"Only draft assessments can be published."});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),allowed=new Set(["course_id","title","assessment_type","max_score","passing_score","max_attempts","time_limit_minutes","questions"]);
  if(!body||Object.keys(body).some(k=>!allowed.has(k)))return send(res,400,{error:"Invalid assessment object."});
  const courseId=body.course_id,title=clean(body.title,180),type=clean(body.assessment_type,20);
  const passing=Number(body.passing_score===undefined?50:body.passing_score),attempts=Number(body.max_attempts===undefined?1:body.max_attempts);
  const timeLimit=body.time_limit_minutes===undefined||body.time_limit_minutes===null||body.time_limit_minutes===""?null:Number(body.time_limit_minutes);
  if(!validUuid(courseId)||title.length<2||!["quiz","assignment","exam"].includes(type))return send(res,400,{error:"Select a course and enter a valid assessment title and type."});
  if(!Number.isFinite(passing)||passing<0||passing>100||!Number.isInteger(attempts)||attempts<1||attempts>10||(timeLimit!==null&&(!Number.isInteger(timeLimit)||timeLimit<1||timeLimit>240)))return send(res,400,{error:"Check passing percentage, attempt limit and time limit."});
  const questions=type==="quiz"?body.questions:null;
  if(type==="quiz"&&(!Array.isArray(questions)||questions.length<1||questions.length>20))return send(res,400,{error:"A quiz must contain 1–20 questions."});
  let total=0;
  if(type==="quiz")for(let i=0;i<questions.length;i++){
    const q=questions[i];
    if(!q||typeof q.question_text!=="string"||q.question_text.trim().length<2||q.question_text.length>2000||!Array.isArray(q.options)||q.options.length<2||q.options.length>6||q.options.filter(o=>o&&o.is_correct===true).length!==1)return send(res,400,{error:"Each quiz question needs 2–6 options and exactly one correct answer."});
    q.points=Number(q.points===undefined?1:q.points);
    if(!Number.isFinite(q.points)||q.points<=0||q.points>1000||q.options.some(o=>!o||typeof o.option_text!=="string"||!o.option_text.trim()||o.option_text.length>500))return send(res,400,{error:"Check question points and option text."});
    total+=q.points;
    q.position=i+1;
    q.options=q.options.map((o,j)=>({option_text:o.option_text.trim(),is_correct:o.is_correct===true,position:j+1}));
  }
  const maxScore=type==="quiz"?total:Number(body.max_score);
  if(!Number.isFinite(maxScore)||maxScore<=0||maxScore>100000)return send(res,400,{error:"Enter a valid maximum score."});
  const payload=JSON.stringify((questions||[]).map(q=>({question_text:q.question_text.trim(),points:q.points,position:q.position,options:q.options})));
  const rows=await sql`with created as (
    insert into public.assessments(course_id,title,assessment_type,max_score,passing_score,max_attempts,time_limit_minutes,status)
    select c.id,${title},${type},${maxScore},${passing},${attempts},${timeLimit},'draft'
    from public.courses c where c.id=${courseId}::uuid and c.status='active'
    returning id,course_id,title,assessment_type,max_score,passing_score,max_attempts,time_limit_minutes,status,created_at
  ), question_data as (
    select * from jsonb_to_recordset(${payload}::jsonb) as q(question_text text,points numeric,position integer,options jsonb)
  ), inserted_questions as (
    insert into public.assessment_questions(assessment_id,question_text,points,position)
    select a.id,q.question_text,q.points,q.position from created a cross join question_data q
    returning id,assessment_id,position
  ), inserted_options as (
    insert into public.assessment_options(question_id,option_text,is_correct,position)
    select iq.id,o.option_text,o.is_correct,o.position from inserted_questions iq
    join question_data q on q.position=iq.position
    cross join lateral jsonb_to_recordset(q.options) as o(option_text text,is_correct boolean,position integer)
    returning id
  ), logged as (
    insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
    select ${actorId}::uuid,'assessment.created','assessment',id,jsonb_build_object('type',assessment_type,'question_count',(select count(*) from inserted_questions)) from created returning id
  ) select a.*,(select count(*)::int from inserted_questions) as question_count from created a`;
  return rows[0]?send(res,201,{assessment:rows[0]}):send(res,409,{error:"The selected course is inactive or unavailable."});
}
async function results(req,res,sql,actorId){
  if(req.method==="GET"){
    const assessmentId=clean(req.query&&req.query.assessment_id,36),enrolmentId=clean(req.query&&req.query.enrolment_id,36);
    if((assessmentId&&!validUuid(assessmentId))||(enrolmentId&&!validUuid(enrolmentId)))return send(res,400,{error:"Invalid assessment or enrolment ID."});
    const rows=await sql`select r.id::text as id,r.assessment_id::text as assessment_id,r.enrolment_id::text as enrolment_id,r.course_id::text as course_id,r.score,r.feedback,r.graded_at,
      a.title as assessment_title,a.assessment_type,a.max_score,a.passing_score,s.full_name,s.student_number,c.title as course_title
      from public.assessment_results r join public.assessments a on a.id=r.assessment_id
      join public.enrolments e on e.id=r.enrolment_id join public.students s on s.id=e.student_id
      join public.courses c on c.id=r.course_id
      where (${assessmentId||null}::uuid is null or r.assessment_id=${assessmentId||null}::uuid)
        and (${enrolmentId||null}::uuid is null or r.enrolment_id=${enrolmentId||null}::uuid)
      order by r.graded_at desc limit 200`;
    return send(res,200,{results:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),assessmentId=body&&body.assessment_id,enrolmentId=body&&body.enrolment_id,score=Number(body&&body.score),feedback=clean(body&&body.feedback,3000);
  if(!body||Object.keys(body).some(k=>!["assessment_id","enrolment_id","score","feedback"].includes(k))||!validUuid(assessmentId)||!validUuid(enrolmentId)||!Number.isFinite(score)||score<0)return send(res,400,{error:"Provide assessment, enrolment, score and feedback."});
  const rows=await sql`with eligible as (
    select a.id as assessment_id,e.id as enrolment_id,a.course_id,a.max_score
    from public.assessments a join public.enrolments e on e.course_id=a.course_id
    join public.students s on s.id=e.student_id
    where a.id=${assessmentId}::uuid and e.id=${enrolmentId}::uuid
      and a.assessment_type in ('assignment','exam') and a.status in ('published','closed')
      and e.status in ('active','completed') and s.status='active' and ${score}<=a.max_score
  ), saved as (
    insert into public.assessment_results(assessment_id,enrolment_id,course_id,score,graded_by,feedback)
    select assessment_id,enrolment_id,course_id,${score},${actorId}::uuid,${feedback} from eligible
    on conflict(assessment_id,enrolment_id) do update set score=excluded.score,graded_by=excluded.graded_by,feedback=excluded.feedback,graded_at=now()
    returning id,assessment_id,enrolment_id,course_id,score,feedback,graded_at
  ), submission_reviewed as (
    update public.assignment_submissions sub set status='reviewed',reviewed_by=${actorId}::uuid,reviewed_at=now(),updated_at=now()
    from saved where sub.assessment_id=saved.assessment_id and sub.enrolment_id=saved.enrolment_id
      and (select assessment_type from public.assessments where id=saved.assessment_id)='assignment'
    returning sub.id
  ), logged as (
    insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
    select ${actorId}::uuid,'assessment_result.graded','assessment_result',id,jsonb_build_object('assessment_id',assessment_id,'enrolment_id',enrolment_id,'score',score) from saved returning id
  ) select * from saved`;
  return rows[0]?send(res,200,{result:rows[0]}):send(res,409,{error:"Assessment must be published or closed, the student actively enrolled, and score within maximum."});
}
async function certificates(req,res,sql,actorId){
  const id=clean(req.query&&req.query.id,36);
  if(id&&!validUuid(id))return send(res,400,{error:"Invalid certificate ID."});
  if(req.method==="GET"){
    const rows=await sql`select cert.id::text as id,cert.enrolment_id::text as enrolment_id,cert.student_id::text as student_id,cert.course_id::text as course_id,
      cert.certificate_number,cert.verification_code,cert.status,cert.issued_at,cert.revoked_at,s.full_name,s.student_number,c.course_code,c.title as course_title
      from public.certificates cert join public.students s on s.id=cert.student_id join public.courses c on c.id=cert.course_id
      where (${id||null}::uuid is null or cert.id=${id||null}::uuid) order by cert.issued_at desc limit 200`;
    return send(res,200,{certificates:rows});
  }
  if(id){
    if(req.method!=="PATCH"){res.setHeader("Allow","GET, POST, PATCH");return send(res,405,{error:"Method not allowed."});}
    const body=bodyObject(req);if(!body||body.status!=="revoked"||Object.keys(body).length!==1)return send(res,400,{error:"Only certificate revocation is supported."});
    const rows=await sql`with changed as (
      update public.certificates set status='revoked',revoked_at=now() where id=${id}::uuid and status='issued'
      returning id,certificate_number,verification_code,status,revoked_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'certificate.revoked','certificate',id,jsonb_build_object('certificate_number',certificate_number) from changed returning id
    ) select * from changed`;
    return rows[0]?send(res,200,{certificate:rows[0]}):send(res,404,{error:"Issued certificate not found."});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST, PATCH");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),enrolmentId=body&&body.enrolment_id;
  if(!body||Object.keys(body).length!==1||!validUuid(enrolmentId))return send(res,400,{error:"Select a valid completed enrolment."});
  const number="YSCMT-"+new Date().getUTCFullYear()+"-"+randomBytes(4).toString("hex").toUpperCase();
  const code=randomBytes(16).toString("hex").toUpperCase();
  const rows=await sql`with eligible as (
    select e.id as enrolment_id,e.student_id,e.course_id from public.enrolments e
    join public.students s on s.id=e.student_id and s.status='active'
    where e.id=${enrolmentId}::uuid and e.status='completed'
      and exists(select 1 from public.assessments a where a.course_id=e.course_id and a.status in ('published','closed'))
      and not exists(select 1 from public.assessments a left join public.assessment_results r on r.assessment_id=a.id and r.enrolment_id=e.id
        where a.course_id=e.course_id and a.status in ('published','closed')
          and (r.id is null or r.score<a.max_score*a.passing_score/100))
  ), issued as (
    insert into public.certificates(enrolment_id,student_id,course_id,certificate_number,verification_code,issued_by)
    select enrolment_id,student_id,course_id,${number},${code},${actorId}::uuid from eligible
    returning id,enrolment_id,student_id,course_id,certificate_number,verification_code,status,issued_at
  ), logged as (
    insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
    select ${actorId}::uuid,'certificate.issued','certificate',id,jsonb_build_object('certificate_number',certificate_number,'enrolment_id',enrolment_id) from issued returning id
  ) select i.*,s.full_name,c.title as course_title,s.student_number from issued i
    join public.students s on s.id=i.student_id join public.courses c on c.id=i.course_id`;
  return rows[0]?send(res,201,{certificate:rows[0]}):send(res,409,{error:"Certificate requires a completed enrolment, at least one published/closed assessment, and a passing result in every assessment."});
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
    const rows=await sql`select cs.id::text as id,cs.course_id::text as course_id,cs.title,cs.starts_at,cs.ends_at,cs.created_at,c.course_code,c.title as course_title,
      (select count(*)::int from public.attendance_records ar where ar.session_id=cs.id) as attendance_count
      from public.class_sessions cs join public.courses c on c.id=cs.course_id
      where (${id||null}::uuid is null or cs.id=${id||null}::uuid)
        and (${courseId||null}::uuid is null or cs.course_id=${courseId||null}::uuid)
      order by cs.starts_at desc limit ${limit}`;
    return send(res,200,{sessions:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),allowed=new Set(["course_id","title","starts_at","ends_at"]);
  if(!body||Object.keys(body).some(k=>!allowed.has(k)))return send(res,400,{error:"A valid class session object is required."});
  const courseId=body.course_id,title=clean(body.title,180),startsAt=body.starts_at,endsAt=body.ends_at;
  if(!validUuid(courseId))return send(res,400,{error:"Select a valid course."});
  if(title.length<2)return send(res,400,{error:"Session title must contain at least 2 characters."});
  if(!validDateTime(startsAt)||!validDateTime(endsAt)||Date.parse(endsAt)<=Date.parse(startsAt))return send(res,400,{error:"Enter valid start and end times. The end must be after the start, with a timezone."});
  const rows=await sql`with eligible as (
      select id from public.courses where id=${courseId}::uuid and status='active'
    ), created as (
      insert into public.class_sessions(course_id,title,starts_at,ends_at)
      select id,${title},${startsAt}::timestamptz,${endsAt}::timestamptz from eligible
      returning id,course_id,title,starts_at,ends_at,created_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'class_session.created','class_session',id,jsonb_build_object('course_id',course_id,'title',title,'starts_at',starts_at,'ends_at',ends_at) from created
      returning id
    ) select * from created`;
  return rows[0]?send(res,201,{session:rows[0]}):send(res,409,{error:"The selected course is inactive or unavailable."});
}
async function attendance(req,res,sql,actorId){
  if(req.method==="GET"){
    const sessionId=clean(req.query&&req.query.session_id,36);
    if(!validUuid(sessionId))return send(res,400,{error:"Select a valid class session."});
    const rows=await sql`select e.id::text as enrolment_id,s.id::text as student_id,s.student_number,s.full_name,
      ar.id::text as attendance_id,ar.status,ar.notes,ar.created_at as recorded_at
      from public.class_sessions cs
      join public.enrolments e on e.course_id=cs.course_id and e.status='active'
      join public.students s on s.id=e.student_id and s.status='active'
      left join public.attendance_records ar on ar.session_id=cs.id and ar.enrolment_id=e.id
      where cs.id=${sessionId}::uuid
      order by s.full_name,s.student_number`;
    return send(res,200,{attendance:rows});
  }
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
  const body=bodyObject(req),allowed=new Set(["session_id","enrolment_id","status","notes"]);
  if(!body||Object.keys(body).some(k=>!allowed.has(k)))return send(res,400,{error:"A valid attendance record is required."});
  const sessionId=body.session_id,enrolmentId=body.enrolment_id,status=clean(body.status,20),notes=clean(body.notes,1000);
  if(!validUuid(sessionId)||!validUuid(enrolmentId))return send(res,400,{error:"Select a valid session and enrolment."});
  if(!["present","absent","late","excused"].includes(status))return send(res,400,{error:"Choose present, absent, late or excused."});
  const rows=await sql`with eligible as (
      select cs.id as session_id,e.id as enrolment_id,cs.course_id
      from public.class_sessions cs
      join public.enrolments e on e.course_id=cs.course_id
      join public.students s on s.id=e.student_id
      where cs.id=${sessionId}::uuid and e.id=${enrolmentId}::uuid
        and e.status='active' and s.status='active'
    ), saved as (
      insert into public.attendance_records(session_id,enrolment_id,course_id,status,recorded_by,notes)
      select session_id,enrolment_id,course_id,${status},${actorId}::uuid,${notes} from eligible
      on conflict(session_id,enrolment_id) do update set
        status=excluded.status,recorded_by=excluded.recorded_by,notes=excluded.notes
      returning id,session_id,enrolment_id,status,notes,created_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'attendance.recorded','attendance',id,jsonb_build_object('session_id',session_id,'enrolment_id',enrolment_id,'status',status) from saved
      returning id
    ) select * from saved`;
  return rows[0]?send(res,200,{record:rows[0]}):send(res,409,{error:"Attendance can only be recorded for an active student enrolled in the session's course."});
}

async function assignmentSubmissions(req,res,sql){
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  const status=clean(req.query&&req.query.status,20);
  if(status&&!["submitted","reviewed"].includes(status))return send(res,400,{error:"Invalid submission status."});
  const rows=await sql`select sub.id::text as id,sub.assessment_id::text as assessment_id,sub.enrolment_id::text as enrolment_id,
    sub.submission_text,sub.resource_url,sub.status,sub.submitted_at,sub.reviewed_at,
    coalesce((select json_agg(json_build_object('id',f.id,'original_filename',f.original_filename,'content_type',f.content_type,'file_size_bytes',f.file_size_bytes) order by f.created_at) from public.assignment_submission_files f where f.submission_id=sub.id),'[]'::json) as files,
    a.title as assessment_title,a.max_score,s.full_name,s.student_number,c.course_code,c.title as course_title
    from public.assignment_submissions sub
    join public.assessments a on a.id=sub.assessment_id
    join public.enrolments e on e.id=sub.enrolment_id
    join public.students s on s.id=e.student_id
    join public.courses c on c.id=sub.course_id
    where a.assessment_type='assignment' and (${status||null}::text is null or sub.status=${status||null})
    order by sub.submitted_at desc limit 200`;
  return send(res,200,{submissions:rows});
}
async function handler(req,res,deps){
  try{
    const auth=await authorize(req,res,deps);if(!auth)return;
    const sql=getStudentSql(),route=clean(req.query&&req.query.route,40);
    if(route==="admin-student-courses")return await courses(req,res,sql,auth.user.id);
    if(route==="admin-student-enrolments")return await enrolments(req,res,sql,auth.user.id);
    if(route==="admin-student-sessions")return await sessions(req,res,sql,auth.user.id);
    if(route==="admin-student-attendance")return await attendance(req,res,sql,auth.user.id);
    if(route==="admin-student-assessments")return await assessments(req,res,sql,auth.user.id);
    if(route==="admin-student-results")return await results(req,res,sql,auth.user.id);
    if(route==="admin-student-certificates")return await certificates(req,res,sql,auth.user.id);
    if(route==="admin-student-submissions")return await assignmentSubmissions(req,res,sql);
    return send(res,404,{error:"Unknown student management route."});
  }catch(error){
    if(error&&error.code==="STUDENT_DATABASE_NOT_CONFIGURED")return send(res,503,{error:"The dedicated Student Management database is not configured."});
    if(error&&error.code==="23505")return send(res,409,{error:"A conflicting course or enrolment record already exists."});
    if(error&&error.code==="23503")return send(res,409,{error:"The selected student or course does not exist."});
    return send(res,503,{error:"Student academic management is temporarily unavailable."});
  }
}
module.exports={handler};

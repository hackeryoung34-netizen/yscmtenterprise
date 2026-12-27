const { getStudentSql } = require("./student-db");

function send(res,status,body){
  res.status(status);
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Pragma","no-cache");
  return res.send(JSON.stringify(body));
}
function uuid(value){return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
function bodyObject(req){return req.body&&typeof req.body==="object"&&!Array.isArray(req.body)?req.body:null;}
async function verifiedStudent(req){
  const [{auth},{fromNodeHeaders}]=await Promise.all([import("./student-auth.mjs"),import("better-auth/node")]);
  const session=await auth.api.getSession({headers:fromNodeHeaders(req.headers)});
  if(!session||!session.user)return {error:"Please sign in to your Student Portal account.",status:401};
  if(session.user.emailVerified!==true)return {error:"Verify your email address before continuing.",status:403};
  const sql=getStudentSql();
  const rows=await sql`select id::text as id,full_name,student_number from public.students where auth_user_id=${session.user.id}::uuid and status='active' limit 1`;
  if(!rows[0])return {error:"This account is not linked to an active YSCMT student record.",status:403};
  return {sql,session,student:rows[0]};
}
async function studentAssessments(req,res){
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
  try{
    const access=await verifiedStudent(req);
    if(access.error)return send(res,access.status,{error:access.error});
    const rows=await access.sql`select coalesce(json_agg(json_build_object(
      'assessment_id',a.id,'enrolment_id',e.id,'enrolment_status',e.status,'course_code',c.course_code,'course_title',c.title,
      'title',a.title,'assessment_type',a.assessment_type,'assessment_status',a.status,'max_score',a.max_score,
      'passing_score',a.passing_score,'max_attempts',a.max_attempts,'time_limit_minutes',a.time_limit_minutes,
      'attempts_used',(select count(*)::int from public.quiz_attempts qa where qa.assessment_id=a.id and qa.enrolment_id=e.id),
      'latest_result',(select json_build_object('score',r.score,'feedback',r.feedback,'graded_at',r.graded_at) from public.assessment_results r where r.assessment_id=a.id and r.enrolment_id=e.id),
      'questions',case when a.assessment_type='quiz' then coalesce((select json_agg(json_build_object(
        'question_id',q.id,'question_text',q.question_text,'points',q.points,
        'options',coalesce((select json_agg(json_build_object('option_id',o.id,'option_text',o.option_text) order by o.position)
          from public.assessment_options o where o.question_id=q.id),'[]'::json)
      ) order by q.position) from public.assessment_questions q where q.assessment_id=a.id),'[]'::json) else '[]'::json end
    ) order by a.created_at desc),'[]'::json) as assessments
    from public.enrolments e join public.courses c on c.id=e.course_id
    join public.assessments a on a.course_id=e.course_id and a.status in ('published','closed')
    where e.student_id=${access.student.id}::uuid and e.status in ('active','completed')`;
    const certificates=await access.sql`select certificate_number,verification_code,status,issued_at,course_id::text as course_id
      from public.certificates where student_id=${access.student.id}::uuid order by issued_at desc`;
    const submissions=await access.sql`select sub.assessment_id::text as assessment_id,sub.enrolment_id::text as enrolment_id,
      sub.submission_text,sub.resource_url,sub.status,sub.submitted_at,sub.reviewed_at,
      coalesce((select json_agg(json_build_object('id',f.id,'original_filename',f.original_filename,'content_type',f.content_type,'file_size_bytes',f.file_size_bytes,'created_at',f.created_at) order by f.created_at) from public.assignment_submission_files f where f.submission_id=sub.id),'[]'::json) as files
      from public.assignment_submissions sub
      where sub.enrolment_id in (select id from public.enrolments where student_id=${access.student.id}::uuid)`;
    const submissionMap=new Map(submissions.map(item=>[item.assessment_id+":"+item.enrolment_id,item]));
    const assessmentItems=rows[0].assessments||[];
    for(const item of assessmentItems)item.submission=submissionMap.get(item.assessment_id+":"+item.enrolment_id)||null;
    return send(res,200,{assessments:assessmentItems,certificates});
  }catch(error){
    console.error("[YSCMT Student Learning]",error&&error.message?error.message:"Learning data unavailable");
    return send(res,503,{error:"Your assessments and results are temporarily unavailable."});
  }
}
async function submitQuiz(req,res){
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  try{
    const access=await verifiedStudent(req);
    if(access.error)return send(res,access.status,{error:access.error});
    const body=bodyObject(req),assessmentId=body&&body.assessment_id,answers=body&&body.answers;
    if(!body||Object.keys(body).some(k=>!["assessment_id","answers"].includes(k))||!uuid(assessmentId)||!Array.isArray(answers)||answers.length<1||answers.length>20)return send(res,400,{error:"Select a quiz and submit all its answers."});
    const seen=new Set();
    for(const answer of answers){
      if(!answer||!uuid(answer.question_id)||!uuid(answer.option_id)||seen.has(answer.question_id))return send(res,400,{error:"Each question must have one valid answer."});
      seen.add(answer.question_id);
    }
    const payload=JSON.stringify(answers);
    const rows=await access.sql`with eligible as materialized (
      select a.id as assessment_id,a.course_id,a.max_attempts,e.id as enrolment_id
      from public.assessments a join public.enrolments e on e.course_id=a.course_id
      where a.id=${assessmentId}::uuid and a.assessment_type='quiz' and a.status='published'
        and e.id in (select e2.id from public.enrolments e2 where e2.student_id=${access.student.id}::uuid and e2.status='active')
    ), input_answers as (
      select * from jsonb_to_recordset(${payload}::jsonb) as answer(question_id uuid,option_id uuid)
    ), valid_answers as (
      select i.question_id,i.option_id,q.points,o.is_correct
      from input_answers i
      join public.assessment_questions q on q.id=i.question_id and q.assessment_id=${assessmentId}::uuid
      join public.assessment_options o on o.id=i.option_id and o.question_id=q.id
    ), started as (
      insert into public.quiz_attempts(assessment_id,enrolment_id,course_id,attempt_number,status,score)
      select e.assessment_id,e.enrolment_id,e.course_id,
        coalesce((select max(qa.attempt_number)+1 from public.quiz_attempts qa where qa.assessment_id=e.assessment_id and qa.enrolment_id=e.enrolment_id),1),
        'submitted',0
      from eligible e
      where (select count(*) from public.assessment_questions q where q.assessment_id=e.assessment_id)=(select count(*) from valid_answers)
        and jsonb_array_length(${payload}::jsonb)=(select count(*) from valid_answers)
        and (select count(*) from public.quiz_attempts qa where qa.assessment_id=e.assessment_id and qa.enrolment_id=e.enrolment_id)<e.max_attempts
      returning id,assessment_id,enrolment_id,course_id,attempt_number
    ), saved_answers as (
      insert into public.quiz_answers(attempt_id,assessment_id,question_id,option_id,points_awarded)
      select st.id,st.assessment_id,va.question_id,va.option_id,case when va.is_correct then va.points else 0 end
      from started st cross join valid_answers va
      returning attempt_id,points_awarded
    ), scored as (
      update public.quiz_attempts qa set score=(select coalesce(sum(sa.points_awarded),0) from saved_answers sa where sa.attempt_id=qa.id)
      from started st where qa.id=st.id
      returning qa.id,qa.assessment_id,qa.enrolment_id,qa.course_id,qa.attempt_number,qa.score
    ), result_saved as (
      insert into public.assessment_results(assessment_id,enrolment_id,course_id,score,graded_by,feedback)
      select sc.assessment_id,sc.enrolment_id,sc.course_id,sc.score,${access.session.user.id}::uuid,'Automatically graded quiz'
      from scored sc
      on conflict(assessment_id,enrolment_id) do update set score=excluded.score,graded_by=excluded.graded_by,feedback=excluded.feedback,graded_at=now()
      returning id,assessment_id,enrolment_id,score,graded_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${access.session.user.id}::uuid,'quiz.submitted','assessment_result',rs.id,jsonb_build_object('assessment_id',rs.assessment_id,'enrolment_id',rs.enrolment_id,'score',rs.score)
      from result_saved rs returning id
    )
    select sc.attempt_number,sc.score,a.max_score,a.passing_score,rs.graded_at
    from scored sc join public.assessments a on a.id=sc.assessment_id
    join result_saved rs on rs.assessment_id=sc.assessment_id and rs.enrolment_id=sc.enrolment_id`;
    if(!rows[0])return send(res,409,{error:"Quiz unavailable, answers incomplete, options invalid, or maximum attempts reached. Refresh your assessments."});
    return send(res,200,{result:rows[0],message:"Quiz submitted and automatically graded."});
  }catch(error){
    console.error("[YSCMT Quiz submission]",error&&error.message?error.message:"Quiz submission failed");
    if(error&&error.code==="23505")return send(res,409,{error:"This quiz attempt has already been submitted. Refresh your results."});
    return send(res,503,{error:"Your quiz could not be submitted. Please try again."});
  }
}
async function submitAssignment(req,res){
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
  try{
    const access=await verifiedStudent(req);
    if(access.error)return send(res,access.status,{error:access.error});
    const body=bodyObject(req),assessmentId=body&&body.assessment_id;
    const submissionText=body&&typeof body.submission_text==="string"?body.submission_text.trim():"";
    const rawUrl=body&&typeof body.resource_url==="string"?body.resource_url.trim():"";
    if(!body||Object.keys(body).some(k=>!["assessment_id","submission_text","resource_url"].includes(k))||!uuid(assessmentId))return send(res,400,{error:"Select a valid assignment."});
    if(submissionText.length>20000)return send(res,400,{error:"Assignment text must be 20,000 characters or fewer."});
    if(!submissionText&&!rawUrl)return send(res,400,{error:"Write your assignment response or provide a resource link."});
    let resourceUrl=null;
    if(rawUrl){
      try{const parsed=new URL(rawUrl);if(parsed.protocol!=="https:"||parsed.username||parsed.password)return send(res,400,{error:"Resource links must use a secure HTTPS address."});resourceUrl=parsed.toString();}
      catch{return send(res,400,{error:"Enter a valid HTTPS resource link."});}
      if(resourceUrl.length>2048)return send(res,400,{error:"Resource link is too long."});
    }
    const rows=await access.sql`with eligible as (
      select a.id as assessment_id,a.course_id,e.id as enrolment_id
      from public.assessments a join public.enrolments e on e.course_id=a.course_id
      where a.id=${assessmentId}::uuid and a.assessment_type='assignment' and a.status='published'
        and e.student_id=${access.student.id}::uuid and e.status='active'
    ), saved as (
      insert into public.assignment_submissions(assessment_id,enrolment_id,course_id,submission_text,resource_url)
      select assessment_id,enrolment_id,course_id,${submissionText},${resourceUrl} from eligible
      on conflict(assessment_id,enrolment_id) do update set
        submission_text=excluded.submission_text,resource_url=excluded.resource_url,
        status='submitted',submitted_at=now(),updated_at=now(),reviewed_by=null,reviewed_at=null
      where public.assignment_submissions.status='submitted'
      returning id,assessment_id,enrolment_id,status,submitted_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${access.session.user.id}::uuid,'assignment.submitted','assignment_submission',id,
        jsonb_build_object('assessment_id',assessment_id,'enrolment_id',enrolment_id) from saved returning id
    ) select * from saved`;
    return rows[0]?send(res,200,{submission:rows[0],message:"Assignment submitted successfully."}):send(res,409,{error:"This assignment is unavailable, your enrolment is not active, or your submission has already been reviewed."});
  }catch(error){
    console.error("[YSCMT Assignment submission]",error&&error.message?error.message:"Assignment submission failed");
    return send(res,503,{error:"Your assignment could not be submitted. Please try again."});
  }
}
async function verifyCertificate(req,res){
  if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{valid:false,error:"Method not allowed."});}
  const code=typeof req.query?.code==="string"?req.query.code.trim().toUpperCase():"";
  if(!/^[A-F0-9]{32}$/.test(code))return send(res,400,{valid:false,error:"Enter a valid certificate verification code."});
  try{
    const sql=getStudentSql();
    const rows=await sql`select cert.status,cert.certificate_number,cert.issued_at,s.full_name,s.student_number,c.title as course_title,c.course_code
      from public.certificates cert join public.students s on s.id=cert.student_id
      join public.courses c on c.id=cert.course_id where cert.verification_code=${code} limit 1`;
    if(!rows[0])return send(res,404,{valid:false,status:"not_found",message:"No YSCMT certificate matches this verification code."});
    if(rows[0].status!=="issued")return send(res,200,{valid:false,status:"revoked",message:"This YSCMT certificate has been revoked."});
    return send(res,200,{valid:true,status:"issued",certificate:rows[0]});
  }catch(error){
    console.error("[YSCMT Certificate verification]",error&&error.message?error.message:"Verification unavailable");
    return send(res,503,{valid:false,error:"Certificate verification is temporarily unavailable."});
  }
}
module.exports={studentAssessments,submitQuiz,submitAssignment,verifyCertificate};

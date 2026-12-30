const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const roots = ["api", "scripts"];
const htmlRoots = ["index.html", "admin", "business-directory", "jobs", "revenue-admin", "services", "marketplace", "advertising", "affiliates", "communications", "events", "templates", "invoice", "portal", "certificate-verify", "social"];
const files = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && (full.endsWith(".js") || full.endsWith(".mjs"))) files.push(full);
  }
}

for (const name of roots) {
  const dir = path.join(root, name);
  if (fs.existsSync(dir)) walk(dir);
}

let failed = false;

const configPath = path.join(root, "vercel.json");
try {
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const rewrites = config.rewrites || [];
  const sources = rewrites.map((rule) => rule.source);
  if (new Set(sources).size !== sources.length) {
    failed = true;
    process.stderr.write("Duplicate Vercel rewrite source detected.\n");
  }
  const requiredRoutes = new Map([
    ["/api/business-directory", "/api/revenue?route=directory"],
    ["/api/admin/business-directory", "/api/revenue?route=admin-directory"],
    ["/api/revenue/health", "/api/revenue?route=health"],
    ["/api/jobs", "/api/revenue?route=jobs"],
    ["/api/admin/jobs", "/api/revenue?route=admin-jobs"],
    ["/api/admin/revenue-health", "/api/revenue?route=admin-health"],
    ["/api/featured-payment", "/api/revenue?route=featured-init"],
    ["/api/featured-payment/verify", "/api/revenue?route=featured-verify"],
    ["/api/featured-payment/webhook", "/api/revenue?route=featured-webhook"],
    ["/api/digital-services", "/api/revenue?route=digital-services"],
    ["/api/marketplace", "/api/revenue?route=marketplace"],
    ["/api/advertising", "/api/revenue?route=advertising"],
    ["/api/affiliates", "/api/revenue?route=affiliates"],
    ["/api/affiliate-click", "/api/revenue?route=affiliate-click"],
    ["/api/communications", "/api/revenue?route=communications"],
    ["/api/admin/enterprise-modules", "/api/revenue?route=admin-enterprise-modules"],
    ["/api/events-sponsorship", "/api/revenue?route=events"],
    ["/api/admin/billing", "/api/revenue?route=admin-billing"],
    ["/api/invoice-payment/webhook", "/api/revenue?route=invoice-webhook"],
    ["/api/invoice-payment", "/api/revenue?route=invoice"],
    ["/api/academy/courses", "/api/revenue?route=academy-courses"],
    ["/api/student/me", "/api/revenue?route=student-me"],
    ["/api/admin/students", "/api/revenue?route=admin-students"],
    ["/api/admin/student-courses", "/api/revenue?route=admin-student-courses"],
    ["/api/admin/student-enrolments", "/api/revenue?route=admin-student-enrolments"],
    ["/api/admin/student-sessions", "/api/revenue?route=admin-student-sessions"],
    ["/api/admin/student-attendance", "/api/revenue?route=admin-student-attendance"],
    ["/api/admin/student-assessments", "/api/revenue?route=admin-student-assessments"],
    ["/api/admin/student-results", "/api/revenue?route=admin-student-results"],
    ["/api/admin/student-certificates", "/api/revenue?route=admin-student-certificates"],
    ["/api/student/assessments", "/api/revenue?route=student-assessments"],
    ["/api/student/quiz-submit", "/api/revenue?route=student-quiz-submit"],
    ["/api/student/assignment-submit", "/api/revenue?route=student-assignment-submit"],
    ["/api/admin/student-submissions", "/api/revenue?route=admin-student-submissions"],
    ["/api/student/assignment-files", "/api/revenue?route=student-assignment-files"],
    ["/api/admin/assignment-file", "/api/revenue?route=admin-assignment-file"],
    ["/api/certificates/verify", "/api/revenue?route=certificate-verify"]
  ]);
  for (const [source, destination] of requiredRoutes) {
    const rule = rewrites.find((item) => item.source === source);
    if (!rule || rule.destination !== destination) {
      failed = true;
      process.stderr.write("Missing or incorrect Vercel rewrite: " + source + "\n");
    }
  }
} catch (error) {
  failed = true;
  process.stderr.write("Invalid vercel.json: " + error.message + "\n");
}

const revenueApiPath = path.join(root, "api", "revenue.js");
if (fs.existsSync(revenueApiPath)) {
  const revenueApi = fs.readFileSync(revenueApiPath, "utf8");
  const paymentGuards = [
    ['Production requires a live Paystack key', 'key.startsWith("sk_live_")'],
    ['Live checkout is blocked outside Production', 'if(process.env.VERCEL_ENV!=="production")return send(res,403'],
    ['Payment verification requires the live Paystack domain', 'function expectedPaystackDomain(){return "live";}'],
    ['Payment domain is verified', 'payment.domain!==expectedPaystackDomain()'],
    ['Webhook signatures are checked', 'verifyWebhookSignature(req,raw)'],
    ['Webhook raw body parsing is enabled', 'bodyParser:false'],
    ['Raw body parser config is assigned after handler export', 'module.exports.config={api:{bodyParser:false}};'],
    ['Webhook delivery idempotency is enabled', 'on conflict(payload_hash)'],
    ['Webhook route is dispatched', 'route==="featured-webhook"'],
    ['Production featured checkout remains disabled until explicitly enabled', 'process.env.REVENUE_PAYMENTS_ENABLED!=="true"']
  ];
  for (const [label, marker] of paymentGuards) {
    if (!revenueApi.includes(marker)) {
      failed = true;
      process.stderr.write("Missing payment safety check: " + label + "\n");
    }
  }
  if (revenueApi.includes("sk_test_")) {
    failed = true;
    process.stderr.write("Test Paystack mode must not exist in the Featured Business payment flow.\n");
  }
}
const revenueSource = fs.existsSync(revenueApiPath) ? fs.readFileSync(revenueApiPath, "utf8") : "";
const academyCatalogueGuard = revenueSource.includes('if(route==="academy-courses")return await academyCourses(req,res);') && revenueSource.includes("where status='active'");
if (!academyCatalogueGuard) { failed = true; process.stderr.write("Academy public catalogue must return only active courses.\\n"); }
const studentApiSourcePath = path.join(root, "api", "_lib", "student-management.js");
const studentApiSource = fs.existsSync(studentApiSourcePath) ? fs.readFileSync(studentApiSourcePath, "utf8") : "";
const studentAcademicSourcePath = path.join(root, "api", "_lib", "student-academics.js");
const studentAcademicSource = fs.existsSync(studentAcademicSourcePath) ? fs.readFileSync(studentAcademicSourcePath, "utf8") : "";
const studentApiGuards = [
  ["Student API route is dispatched through the existing function", revenueSource.includes('if(route==="admin-students")return await studentManagement.handler(req,res,{centralAdminAuth,getRevenueSql});')],
  ["Student API requires Super Admin server-side", studentApiSource.includes('auth.role !== "super_admin"')],
  ["Student API uses a dedicated database client", studentApiSource.includes("getStudentSql()") && fs.existsSync(path.join(root, "api", "_lib", "student-db.js"))],
  ["Student API responses disable caching", studentApiSource.includes('res.setHeader("Cache-Control", "no-store")')],
  ["Student mutations write audit records", studentApiSource.includes("student_admin_audit_logs")],
  ["Course and enrolment APIs require Super Admin", studentAcademicSource.includes('auth.role!=="super_admin"')],
  ["Course and enrolment mutations are audit logged", studentAcademicSource.includes("student_admin_audit_logs")],
  ["Course retakes use database-assigned attempt numbers", studentAcademicSource.includes("attempt_number") && !studentAcademicSource.includes("body.attempt_number")],
  ["Class sessions and attendance share the Super Admin academic API", revenueSource.includes("admin-student-sessions") && revenueSource.includes("admin-student-attendance") && studentAcademicSource.includes('route==="admin-student-sessions"') && studentAcademicSource.includes('route==="admin-student-attendance"')],
  ["Class session and attendance mutations are audit logged", studentAcademicSource.includes("class_session.created") && studentAcademicSource.includes("attendance.recorded") && studentAcademicSource.includes("student_admin_audit_logs")],
  ["Attendance is constrained to an active enrolment in the session course", studentAcademicSource.includes("e.course_id=cs.course_id") && studentAcademicSource.includes("e.status='active'") && studentAcademicSource.includes("on conflict(session_id,enrolment_id)")],
  ["Class session times require an explicit timezone and valid duration", studentAcademicSource.includes("function validDateTime(value)") && studentAcademicSource.includes("Date.parse(endsAt)<=Date.parse(startsAt)")],
  ["Student schedule and attendance are scoped to the authenticated student", revenueSource.includes("where e.student_id=s.id") && revenueSource.includes("s.auth_user_id=${session.user.id}::uuid") && revenueSource.includes("attendance_status")],
  ["Assessment APIs are Super Admin protected and audit logged", studentAcademicSource.includes('route==="admin-student-assessments"') && studentAcademicSource.includes('route==="admin-student-results"') && studentAcademicSource.includes('route==="admin-student-certificates"') && studentAcademicSource.includes("assessment_result.graded") && studentAcademicSource.includes("certificate.issued")],
  ["Quiz questions require one correct option and are published only after validation", studentAcademicSource.includes("correct_count<>1") && studentAcademicSource.includes("assessment_options") && studentAcademicSource.includes("passing_score")],
  ["Certificates require completed enrolment and passing all published assessments", studentAcademicSource.includes("e.status='completed'") && studentAcademicSource.includes("r.score<a.max_score*a.passing_score/100")],
  ["Student quiz submission is session-bound and automatically graded", fs.existsSync(path.join(root,"api","_lib","student-learning.js")) && fs.readFileSync(path.join(root,"api","_lib","student-learning.js"),"utf8").includes("auth_user_id=") && fs.readFileSync(path.join(root,"api","_lib","student-learning.js"),"utf8").includes("Automatically graded quiz")],
  ["Public certificate verification validates issued status", fs.existsSync(path.join(root,"api","_lib","student-learning.js")) && fs.readFileSync(path.join(root,"api","_lib","student-learning.js"),"utf8").includes('rows[0].status!=="issued"')],
  ["Quiz submission hides correct answers and verifies student ownership", fs.existsSync(path.join(root,"api","_lib","student-learning.js")) && fs.readFileSync(path.join(root,"api","_lib","student-learning.js"),"utf8").includes("auth_user_id=") && !fs.readFileSync(path.join(root,"api","_lib","student-learning.js"),"utf8").includes("'is_correct',o.is_correct")],
  ["Student quiz UI submits question and option IDs only", fs.existsSync(path.join(root,"portal","index.html")) && fs.readFileSync(path.join(root,"portal","index.html"),"utf8").includes("/api/student/quiz-submit")],
  ["Certificate verification page exists", fs.existsSync(path.join(root,"certificate-verify","index.html"))],
  ["Assessment quiz migration is versioned", fs.existsSync(path.join(root,"database","student-management","006_assessments_quizzes.sql"))],
  ["Assignment submissions are linked to verified student sessions", fs.existsSync(path.join(root,"api","_lib","student-learning.js")) && fs.readFileSync(path.join(root,"api","_lib","student-learning.js"),"utf8").includes("async function submitAssignment") && fs.readFileSync(path.join(root,"api","_lib","student-learning.js"),"utf8").includes("assignment_submissions")],
  ["Assignment submission administration is Super Admin protected", studentAcademicSource.includes('route==="admin-student-submissions"') && studentAcademicSource.includes("assignmentSubmissions(req,res,sql)")],
  ["Assignment submission and review are exposed in the portal dashboards", fs.readFileSync(path.join(root,"portal","index.html"),"utf8").includes("/api/student/assignment-submit") && fs.readFileSync(path.join(root,"admin","index.html"),"utf8").includes("assignmentSubmissionList")],
  ["Private assignment file routes are dispatched through the shared API function", revenueSource.includes('route==="student-assignment-files"') && revenueSource.includes('route==="admin-assignment-file"') && fs.existsSync(path.join(root,"api","_lib","student-assignment-files.js"))],
  ["Assignment file uploads validate size, MIME signature and student ownership", fs.readFileSync(path.join(root,"api","_lib","student-assignment-files.js"),"utf8").includes("MAX=4*1024*1024") && fs.readFileSync(path.join(root,"api","_lib","student-assignment-files.js"),"utf8").includes("function magic") && fs.readFileSync(path.join(root,"api","_lib","student-assignment-files.js"),"utf8").includes("auth_user_id=")],
  ["Assignment file downloads are private and Super Admin protected", fs.readFileSync(path.join(root,"api","_lib","student-assignment-files.js"),"utf8").includes('auth.role!=="super_admin"') && fs.readFileSync(path.join(root,"portal","index.html"),"utf8").includes("/api/student/assignment-files?file_id=") && fs.readFileSync(path.join(root,"admin","index.html"),"utf8").includes("/api/admin/assignment-file?file_id=")],
  ["Student and admin dashboards expose assignment file upload and download", fs.readFileSync(path.join(root,"portal","index.html"),"utf8").includes('type="file"') && fs.readFileSync(path.join(root,"admin","index.html"),"utf8").includes("Attachments")],
  ["Assignment file metadata migration is repeatable", fs.readFileSync(path.join(root,"database","student-management","008_assignment_submission_files.sql"),"utf8").includes("create table if not exists")],
  ["Certificate verification supports printing and saving", fs.readFileSync(path.join(root,"certificate-verify","index.html"),"utf8").includes("window.print()")],
];
for (const [label, ok] of studentApiGuards) {
  if (!ok) {
    failed = true;
    process.stderr.write("Missing student management safety check: " + label + "\n");
  }
}


if (!revenueSource.includes('if(route==="admin-session")return await adminSession(req,res,getRevenueSql());') ||
    !revenueSource.includes('if(route==="admin-roles")return await centralAdminRoles(req,res,getRevenueSql());') ||
    !revenueSource.includes("async function adminSession(req,res,sql)") ||
    !revenueSource.includes("async function centralAdminRoles(req,res,sql)")) {
  failed = true;
  process.stderr.write("Missing server-enforced central admin RBAC routes.\\n");
}

const studentAuthPath = path.join(root, "api", "_lib", "student-auth.mjs");
const studentAuthSource = fs.existsSync(studentAuthPath) ? fs.readFileSync(studentAuthPath, "utf8") : "";
const studentAuthRoutePath = path.join(root, "api", "auth", "[...all].js");
const studentAuthRouteSource = fs.existsSync(studentAuthRoutePath) ? fs.readFileSync(studentAuthRoutePath, "utf8") : "";
const studentAuthGuards = [
  ["Student registration is limited to an active pre-created student record", studentAuthSource.includes("status='active'") && studentAuthSource.includes("auth_user_id is null")],
  ["Student accounts link only after successful email verification", studentAuthSource.includes("afterEmailVerification: async (user)") && studentAuthSource.includes("user.emailVerified !== true") && !/create:\s*\{[\s\S]*?after:\s*async\s*\(user\)/.test(studentAuthSource)],
  ["Student registration requires email verification", studentAuthSource.includes("requireEmailVerification: true") && studentAuthSource.includes("sendOnSignUp: true")],
  ["Student passwords require at least 12 characters", studentAuthSource.includes("minPasswordLength: 12")],
  ["Student password complexity is enforced on the server", studentAuthSource.includes("createAuthMiddleware") && studentAuthSource.includes("!/[A-Z]/.test(password)")],
  ["Student authentication uses UUID identifiers", studentAuthSource.includes('generateId: "uuid"')],
  ["Student auth has explicit production trusted origins", studentAuthSource.includes("https://www.yscmtenterprise.ng") && studentAuthSource.includes("https://yscmtenterprise.ng")],
  ["Student auth API disables body parsing for Better Auth", studentAuthRouteSource.includes("bodyParser: false")],
  ["Student Dashboard profile requires a verified Better Auth session", revenueSource.includes('if(session.user.emailVerified!==true)') && revenueSource.includes('route==="student-me"')]
];
for (const [label, ok] of studentAuthGuards) {
  if (!ok) {
    failed = true;
    process.stderr.write("Missing Student Portal authentication safety check: " + label + "\\n");
  }
}
const billingSourcePath = path.join(root, "api", "_lib", "billing.js");
const reviewMigrationPath = path.join(root, "migrations", "017_customer_reviews.sql");
const reviewMigrationSource = fs.existsSync(reviewMigrationPath) ? fs.readFileSync(reviewMigrationPath, "utf8") : "";
const billingSource = fs.existsSync(billingSourcePath) ? fs.readFileSync(billingSourcePath, "utf8") : "";
const customerPortalPath = path.join(root, "customer-portal", "index.html");
const customerPortalSource = fs.existsSync(customerPortalPath) ? fs.readFileSync(customerPortalPath, "utf8") : "";
const adminBillingPath = path.join(root, "revenue-admin", "billing.html");
const adminBillingSource = fs.existsSync(adminBillingPath) ? fs.readFileSync(adminBillingPath, "utf8") : "";
const homeSource = fs.readFileSync(path.join(root, "index.html"), "utf8");
const reviewGuards = [
  ["Public review route is dispatched", revenueSource.includes('if(route==="customer-reviews")return await billing.customerReviews(req,res,getRevenueSql());')],
  ["Customer review endpoint only returns approved reviews", billingSource.includes("where r.status='approved'")],
  ["Review submission is bound to the portal customer's email", billingSource.includes("lower(customer_email)=${access.customer_email}")],
  ["Only closed support tickets may be reviewed", billingSource.includes('ticket[0].status!=="closed"')],
  ["A ticket can only receive one review", reviewMigrationSource.includes("enterprise_customer_reviews_one_per_source")],
  ["Admin review moderation is available", billingSource.includes('action==="moderate_customer_review"')],
  ["Admin review moderation is audit logged", billingSource.includes("'customer_review_moderated'")],
  ["Customer portal contains the review form", customerPortalSource.includes('action:"submit_review"')],
  ["Admin dashboard contains review moderation controls", adminBillingSource.includes("moderate_customer_review")],
  ["Homepage displays approved customer reviews", homeSource.includes("/api/revenue?route=customer-reviews")]
];
for (const [label, ok] of reviewGuards) {
  if (!ok) {
    failed = true;
    process.stderr.write("Missing customer review safety check: " + label + "\\n");
  }
}

const loyaltyMigrationPath = path.join(root, "migrations", "018_customer_loyalty.sql");
const loyaltyMigrationSource = fs.existsSync(loyaltyMigrationPath) ? fs.readFileSync(loyaltyMigrationPath, "utf8") : "";
const loyaltyGuards = [
  ["Verified invoice payments award points idempotently", billingSource.includes("enterprise_customer_loyalty_ledger") && billingSource.includes("on conflict(source_type,source_id) do nothing")],
  ["Customer portal exposes loyalty balance", billingSource.includes("loyalty_history") && billingSource.includes("enterprise_customer_loyalty_ledger")],
  ["Admin billing exposes customer loyalty balances", billingSource.includes("group by customer_email,customer_name")],
  ["Customer portal displays loyalty points", customerPortalSource.includes("YSCMT Rewards") && customerPortalSource.includes("points_balance")],
  ["Admin dashboard displays loyalty balances", adminBillingSource.includes("renderLoyalty") && adminBillingSource.includes("Customer Loyalty & Rewards")],
  ["Loyalty ledger has idempotent invoice source", loyaltyMigrationSource.includes("unique(source_type,source_id)")]
];
for (const [label, ok] of loyaltyGuards) {
  if (!ok) {
    failed = true;
    process.stderr.write("Missing customer loyalty safety check: " + label + "\\n");
  }
}
const retentionGuards = [
  ["Retention segments are derived from verified paid invoices and subscription activity", billingSource.includes("last_paid_at") && billingSource.includes("last_subscription_update") && billingSource.includes("as segment")],
  ["Admin retention dashboard is present", adminBillingSource.includes("Customer Retention & Win-back") && adminBillingSource.includes("renderRetention")],
  ["Win-back outreach is manual and not automatically sent", adminBillingSource.includes("Copy follow-up message") && adminBillingSource.includes("nothing is sent automatically")]
];
for (const [label, ok] of retentionGuards) {
  if (!ok) {
    failed = true;
    process.stderr.write("Missing customer retention safety check: " + label + "\\n");
  }
}
const socialApiPath = path.join(root, "api", "_lib", "social.js");
const socialApiSource = fs.existsSync(socialApiPath) ? fs.readFileSync(socialApiPath, "utf8") : "";
const socialPagePath = path.join(root, "social", "index.html");
const socialPageSource = fs.existsSync(socialPagePath) ? fs.readFileSync(socialPagePath, "utf8") : "";
const socialMediaGuards = [
  ["Social media uploads require a verified session", socialApiSource.includes('const user=await requireUser(req,res);if(!user)return;') && socialApiSource.includes("async function mediaPresign")],
  ["Social media uploads use short-lived signed PUT URLs", socialApiSource.includes("getSignedUrl(mediaStore(),command,{expiresIn:300})")],
  ["Social storage CORS is restricted to YSCMT website origins", socialApiSource.includes("PutBucketCorsCommand") && socialApiSource.includes("https://www.yscmtenterprise.ng") && socialApiSource.includes("https://yscmtenterprise.ng")],
  ["Social media uploads restrict MIME types and sizes, with 1 GB post media and 15 MB profile images", socialApiSource.includes('["video/mp4"') && socialApiSource.includes("MAX_POST_MEDIA_BYTES=1024*1024*1024") && socialApiSource.includes("MAX_PROFILE_IMAGE_BYTES=15*1024*1024") && socialApiSource.includes("video/quicktime") && socialApiSource.includes("size>rule.max")],
  ["Profile images are restricted to the signed-in user's object prefix", socialApiSource.includes('"social/"+user.id+"/"+purpose+"/"')],
  ["Post media is verified against object storage before publishing", socialApiSource.includes("checkUploadedObject(key,type,size)") && socialApiSource.includes("social_post_media")],
  ["Uploaded images and videos are checked by file signature", socialApiSource.includes('subarray(4,8).toString("ascii")==="ftyp"') && socialApiSource.includes("0x1a,0x45,0xdf,0xa3")],
  ["Social media schema migrations are versioned", fs.existsSync(path.join(root,"database","social","002_social_media.sql")) && fs.existsSync(path.join(root,"database","social","003_media_only_posts.sql")) && fs.existsSync(path.join(root,"database","social","004_quicktime_video.sql"))],
  ["Social feed signs private media URLs before returning posts", socialApiSource.includes("author_avatar_url:await signedMediaUrl") && socialApiSource.includes("url:await signedMediaUrl(item.object_key)")],
  ["Social client uploads media directly to private object storage", socialPageSource.includes("/api/social/media/presign") && socialPageSource.includes('xhr.open("PUT",data.upload_url)') && socialPageSource.includes("xhr.upload.onprogress") && socialPageSource.includes("/api/social/media/profile")]
];
for (const [label, ok] of socialMediaGuards) {
  if (!ok) {
    failed = true;
    process.stderr.write("Missing YSCMT Social media safety check: " + label + "\\n");
  }
}

const socialModerationPath = path.join(root, "api", "_lib", "social-moderation.js");
const socialModerationSource = fs.existsSync(socialModerationPath) ? fs.readFileSync(socialModerationPath, "utf8") : "";
const socialModerationMigrationPath = path.join(root, "database", "social", "007_social_moderation.sql");
const socialModerationMigration = fs.existsSync(socialModerationMigrationPath) ? fs.readFileSync(socialModerationMigrationPath, "utf8") : "";
const socialModerationGuards = [
  ["Social report quota uses an atomic per-reporter counter upsert", socialApiSource.includes("public.social_report_rate_limits") && socialApiSource.includes("ON CONFLICT (reporter_id) DO UPDATE") && socialApiSource.includes("LEAST(public.social_report_rate_limits.submission_count+1,6)")],
  ["Social report insertion is gated by the atomic one-hour quota", socialApiSource.includes("FROM rate_limit WHERE submission_count<=5") && socialApiSource.includes("ON CONFLICT (reporter_id,target_type,target_id) WHERE status='open' DO NOTHING")],  ["Social report targets are checked before insertion", socialApiSource.includes("target_exists AS MATERIALIZED") && socialApiSource.includes("public.social_posts") && socialApiSource.includes("public.social_comments") && socialApiSource.includes("public.social_profiles")],
  ["Social moderation route is registered", revenueSource.includes('if(route==="admin-social-moderation")return await socialModeration.handler(req,res,{centralAdminAuth,getRevenueSql,getStudentSql});')],
  ["Social moderation requires Super Admin server-side", socialModerationSource.includes('auth.role !== "super_admin"')],
  ["Social moderation validates report IDs, statuses and note length", socialModerationSource.includes("UUID.test(reportId)") && socialModerationSource.includes('["reviewed", "actioned", "dismissed"]') && socialModerationSource.includes("note.length > 1000")],
  ["Social moderation updates and audits in one SQL statement", socialModerationSource.includes("WITH selected AS MATERIALIZED") && socialModerationSource.includes("UPDATE public.social_reports") && socialModerationSource.includes("INSERT INTO public.social_moderation_audit_logs")],
  ["Social moderation migration adds review metadata and audit log", socialModerationMigration.includes("reviewed_by uuid") && socialModerationMigration.includes("CREATE TABLE IF NOT EXISTS public.social_moderation_audit_logs")],
  ["Social moderation prevents duplicate open reports", socialModerationMigration.includes("social_reports_one_open_per_reporter_target_idx")],
  ["Social report quota migration creates the server-side counter", socialModerationMigration.includes("CREATE TABLE IF NOT EXISTS public.social_report_rate_limits") && socialModerationMigration.includes("submission_count BETWEEN 0 AND 6")],
  ["Social moderation audit log is append-only for the app role", socialModerationMigration.includes("REVOKE ALL ON TABLE public.social_moderation_audit_logs FROM yscmt_student_app") && socialModerationMigration.includes("GRANT SELECT, INSERT ON TABLE public.social_moderation_audit_logs TO yscmt_student_app")],
  ["Social moderation UI escapes dynamic report content", fs.readFileSync(path.join(root, "admin", "index.html"), "utf8").includes("function htmlSafe(value)") && fs.readFileSync(path.join(root, "admin", "index.html"), "utf8").includes("htmlSafe(item.target_preview") && fs.readFileSync(path.join(root, "admin", "index.html"), "utf8").includes("htmlSafe(item.reason)")],
  ["Social moderation UI is wired to the Super Admin dashboard", fs.readFileSync(path.join(root, "admin", "index.html"), "utf8").includes("loadSocialReports()") && fs.readFileSync(path.join(root, "admin", "index.html"), "utf8").includes("data-social-status")],
];
for (const [label, ok] of socialModerationGuards) {
  if (!ok) {
    failed = true;
    process.stderr.write("Missing YSCMT Social moderation safety check: " + label + "\\n");
  }
}
const apiFunctionFiles = files.filter((file) => {
  const relative = path.relative(root, file).split(path.sep);
  return relative[0] === "api" && !relative.some((part) => part.startsWith("_"));
});
if (apiFunctionFiles.length > 12) {
  failed = true;
  process.stderr.write("Vercel Hobby function limit exceeded: " + apiFunctionFiles.length + " API functions (maximum 12).\n");
}

for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write(result.stderr || result.stdout || `Syntax check failed: ${file}\n`);
  }
}

for (const name of htmlRoots) {
  const target = path.join(root, name);
  if (!fs.existsSync(target)) continue;
  const htmlFiles = fs.statSync(target).isFile()
    ? [target]
    : fs.readdirSync(target, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
        .map((entry) => path.join(target, entry.name));
  for (const file of htmlFiles) {
    const source = fs.readFileSync(file, "utf8");
    const scripts = [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter((match) => !/\btype\s*=\s*["']application\/ld\+json["']/i.test(match[1]));
    for (let i = 0; i < scripts.length; i++) {
      try {
        new vm.Script(scripts[i][2], { filename: file + "#script-" + (i + 1) });
      } catch (error) {
        failed = true;
        process.stderr.write(String(error) + "\n");
      }
    }
  }
}

if (failed) process.exit(1);
process.stdout.write("Build check passed: " + files.length + " JavaScript files, inline HTML scripts, Vercel rewrites, and " + apiFunctionFiles.length + " API functions checked.\n");

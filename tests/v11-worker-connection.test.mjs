import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('v11 exposes a read-only Worker connection check', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  assert.match(html, /id="srvTest"/);
  assert.match(html, /action:"get_recent_tasks",limit:1/);
  assert.match(html, /"Authorization":"Bearer "\+token/);
  assert.match(html, /"X-Representative-Authorization":"Bearer "\+rep/);
  assert.match(html, /response\.ok&&Array\.isArray\(data\.tasks\)/);
  assert.match(html, /보안을 위해 HTTPS 주소만 연결할 수 있습니다/);
  assert.doesNotMatch(html.match(/\$\("#srvTest"\)\.onclick=async\(\)=>\{([\s\S]*?)\n\};/)?.[1] || '', /representative_decision|create_task|task:/);
});

test('v11 distinguishes general and representative token authentication failures', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  assert.match(html, /접근 토큰이 Worker Secret과 일치하지 않습니다/);
  assert.match(html, /대표 전용 토큰이 Worker Secret과 일치하지 않습니다/);
});

test('v11 rejects corrupt persisted workflow payloads before sending Worker requests', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  const start = html.indexOf('async function srvRun(job)');
  const end = html.indexOf('function srvShowResult(d)', start);
  assert.ok(start >= 0 && end > start, 'srvRun must exist');
  const runner = html.slice(start, end);
  assert.match(runner, /typeof payload\.task!=="string"\|\|!payload\.task\.trim\(\)/);
  assert.match(runner, /payload\.employees\.some\(employee=>employee&&String\(employee\.id\)==="COO"\)/);
  assert.match(runner, /String\(payload\.taskId\|\|""\)!==String\(job\.taskId\)/);
  assert.ok(runner.indexOf('저장된 업무 지시 내용이 비어 있어 서버로 전송하지 않았습니다') < runner.indexOf('srvPost(job.payload)'));
});

test('v11 resumes checkpointed Worker responses returned with HTTP 200', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  const start = html.indexOf('async function srvRun(job)');
  const end = html.indexOf('function srvShowResult(d)', start);
  assert.ok(start >= 0 && end > start, 'srvRun must exist');
  const runner = html.slice(start, end);
  assert.match(runner, /r\.status===200&&d\.resumeRequired===true/);
  assert.match(runner, /d\.status==="WAITING_FOR_API_QUOTA"/);
  assert.ok(
    runner.indexOf('const retry=') < runner.indexOf('if(r.status===200&&d.status)'),
    'resumable status responses must be handled before terminal status responses'
  );
  assert.match(runner, /서버 체크포인트 저장 확인/);
});

test('v11 automatically retries resumable tasks with persisted exponential backoff', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  assert.match(html, /function srvScheduleResume\(job,increment\)/);
  assert.match(html, /saved\.retryAttempt=attempt/);
  assert.match(html, /saved\.nextRetryAt=due/);
  assert.match(html, /else srvScheduleResume\(job,true\)/);
  assert.match(html, /srvScheduleResume\(srvPendingGet\(\),false\)/);
  assert.match(html, /업무와 체크포인트를 보존했습니다\. 자동 재개를 예약했습니다/);
});

test('v11 does not overwrite a persisted task when another directive is submitted', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  const start = html.indexOf('if(e.id==="alex"&&st.wfOn)');
  const end = html.indexOf('if(st.busy[e.id])return;', start);
  assert.ok(start >= 0 && end > start, 'Alex workflow send guard must exist');
  const sendGuard = html.slice(start, end);
  assert.match(sendGuard, /srvCfg\.on&&srvPendingGet\(\)&&text\.trim\(\)!=="이어서"/);
  assert.match(sendGuard, /기존 업무가 끝난 뒤 새 업무를 접수하겠습니다/);
});

test('v11 automatically verifies representative authentication and resumes pending work after saving server settings', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  const start = html.indexOf('$("#aiSave").onclick=()=>{');
  const end = html.indexOf('/* ---------- add employee ---------- */', start);
  assert.ok(start >= 0 && end > start, 'AI settings save handler must exist');
  const saveHandler = html.slice(start, end);
  assert.match(saveHandler, /if\(srvCfg\.on&&srvCfg\.url&&srvCfg\.token&&srvCfg\.rep\)/);
  assert.match(saveHandler, /if\(srvPendingGet\(\)\)srvScheduleResume\(srvPendingGet\(\),false\)/);
  assert.match(saveHandler, /setTimeout\(\(\)=>srvRestoreCeoReportInbox\(\),500\)/);
});


test('v11 persists a complete task payload that matches the Worker execution contract', async () => {
  const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');
  const worker = await readFile(new URL('../worker/SW_AI_OFFICE_Worker_v51_22_completion_audit.js', import.meta.url), 'utf8');
  const start = html.indexOf('async function runDirectiveServer(text,f,auto){');
  const end = html.indexOf('/* ---------- AI Config Modal ---------- */', start);
  assert.ok(start >= 0 && end > start, 'server task intake function must exist');
  const intake = html.slice(start, end);

  assert.match(intake, /const full=\(text\+\(f\?["']\\n\\n\[첨부 파일:/);
  assert.match(intake, /const employees=srvEmployees\(\)/);
  assert.match(intake, /job=\{taskId:taskId,payload:\{task:full,employees:employees,taskId:taskId,idempotencyKey:taskId\}\}/);
  assert.match(intake, /localStorage\.setItem\(SRV_PENDING,JSON\.stringify\(job\)\)/);

  const employeeBuilder = html.slice(html.indexOf('function srvEmployees(){'), html.indexOf('async function srvPost', html.indexOf('function srvEmployees(){')));
  assert.match(employeeBuilder, /id:coo\?"COO":e\.id/);
  assert.match(employeeBuilder, /if\(e\.id==="ceo1"\)return/);

  assert.match(worker, /if \(typeof body\.task !== "string"\)/);
  assert.match(worker, /task = body\.task\.trim\(\)/);
  assert.match(worker, /if \(!task\) return json\(\{ error: "업무 지시 내용이 비어 있습니다\." \}, 400\)/);
  assert.match(worker, /body\.idempotencyKey != null && typeof body\.idempotencyKey !== "string"/);
  assert.match(worker, /idempotencyKey = String\(body\.idempotencyKey \|\| taskId\)\.trim\(\)/);
});

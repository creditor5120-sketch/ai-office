import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const html = await readFile(new URL('../office-v11-preview.html', import.meta.url), 'utf8');

test('v11 CEO room renders locally saved final reports as a visible inbox', () => {
  assert.match(html, /id="ceoReportInbox"/);
  assert.match(html, /id="ceoReportInboxHeading"/);
  assert.match(html, /id="ceoReportInboxList"/);
  assert.match(html, /function renderCeoReportInbox\(\)/);
  assert.match(html, /Array\.isArray\(st\.hist\.ceo1\)\?st\.hist\.ceo1:\[\]/);
  assert.match(html, /message\.show\|\|message\.content/);
  assert.match(html, /if\(e\.id==="ceo1"\)renderCeoReportInbox\(\)/);
});

test('CEO report cards preserve the existing server approval and rejection actions', () => {
  assert.match(html, /reject\.onclick=\(\)=>srvDecide\(act,"REJECT"\)/);
  assert.match(html, /approve\.onclick=\(\)=>srvDecide\(act,"APPROVE"\)/);
  assert.match(html, /act\.releaseAllowed/);
  assert.match(html, /승인 보류 사유:/);
});

test('server report inbox restores reports from D1 using representative-only read authentication', () => {
  assert.match(html, /id="ceoReportRefresh"/);
  assert.match(html, /id="ceoReportInboxSource"/);
  assert.match(html, /async function srvRestoreCeoReportInbox\(\)/);
  assert.match(html, /action:"get_recent_tasks",limit:30\},srvReadAuth\(\)/);
  assert.ok(html.includes('action:"get_task_history",taskId:String(task.taskId||"")},srvReadAuth()'));
  assert.ok(html.includes('function srvReadAuth(){return {"X-Representative-Authorization":"Bearer "+srvCfg.rep};}'));
  assert.match(html, /서버 저장 · 업무번호/);
  assert.match(html, /대표 전용 토큰 \(보고 조회·승인·반려에 사용\)/);
});

test('v11 preview reserves iPad safe areas and fits the office above the market ticker', () => {
  assert.ok(html.includes('body{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'));
  assert.ok(html.includes('@media (max-width:1024px) and (pointer:coarse)'));
  assert.ok(html.includes('.app{height:100%;min-height:0;padding-bottom:38px}'));
  assert.ok(html.includes('header{flex:none;flex-wrap:nowrap;min-height:48px;padding:6px 10px;gap:8px}'));
  assert.ok(html.includes('#stage{order:1;flex:0 1 36%'));
  assert.ok(html.includes('#strip{order:2;flex:0 0 clamp(68px,10dvh,92px)'));
  assert.ok(html.includes('#chat{order:3;flex:1 1 0;min-height:0'));
  assert.ok(html.includes('.market-ticker{bottom:env(safe-area-inset-bottom,0px)}'));
  assert.ok(!html.includes('padding-top:max(6px,env(safe-area-inset-top,0px))'));
  assert.ok(!html.includes('padding-bottom:calc(38px + env(safe-area-inset-bottom,0px))'));
});

test('v11 preview inline scripts remain syntactically valid', () => {
  const inlineScripts = html.split('<script>').slice(1).map(part => part.split('</script>')[0]);
  inlineScripts.forEach(script => new Script(script));
});

test('CEO inbox status reports active, waiting, and failed server tasks', () => {
  assert.match(html, /const activeCount=tasks\.filter\(task=>\["RECEIVED","PROCESSING","PAUSED","WAITING_FOR_API_QUOTA"\]/);
  assert.match(html, /const failedCount=tasks\.filter\(task=>String\(task\.status\|\|""\)\.toUpperCase\(\)==="PROCESSING_FAILED"\)/);
  assert.match(html, /진행\/대기 "\+activeCount\+"건 · 실패 "\+failedCount\+"건/);
});

test('one failed D1 history lookup does not stop restoring later CEO reports', () => {
  const start = html.indexOf('async function srvRestoreCeoReportInbox(){');
  const end = html.indexOf('$("#ceoReportRefresh").onclick', start);
  assert.ok(start >= 0 && end > start);
  const restore = html.slice(start, end);
  assert.match(restore, /let historyErrors=0/);
  assert.match(restore, /if\(detail\.status!==200\|\|!detail\.data\|\|!detail\.data\.result\)\{historyErrors\+\+;continue;\}/);
  assert.match(restore, /if\(typeof result\.reply!=="string"\|\|!result\.reply\.trim\(\)\)\{historyErrors\+\+;continue;\}/);
  assert.match(restore, /catch\(error\)\{historyErrors\+\+;/);
  assert.match(restore, /상세 이력 조회 실패 "\+historyErrors\+"건/);
});

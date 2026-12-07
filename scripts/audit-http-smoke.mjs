// Runs only local fixture processes. No production URLs, keys or user data are used.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { writeFile, rm } from 'node:fs/promises';
const env = { ...process.env, DATABASE_URL:'postgres://postgres:postgres@127.0.0.1:6543/postgres', DB_SSL:'disable',
  JWT_SECRET:'local-audit-build-secret-2026', MANAGE_DELETE_PASSWORD:'local-audit-delete', ABLY_API_KEY:'', NEXT_TELEMETRY_DISABLED:'1' };
const processes=[];const results=[];let cookie='';
function start(args){const p=spawn(process.execPath,args,{env,stdio:['ignore','pipe','pipe']});processes.push(p);let logs='';p.stdout.on('data',b=>{logs+=b});p.stderr.on('data',b=>{logs+=b});return {p,logs:()=>logs};}
async function waitUntil(fn){let last;for(let i=0;i<100;i++){try{if(await fn())return;}catch(e){last=e;}await new Promise(r=>setTimeout(r,100));}throw last??new Error('Local process did not become ready');}
async function call(method,path,body,status=200,auth=true){
 const r=await fetch('http://127.0.0.1:3100'+path,{method,headers:{'Content-Type':'application/json',...(auth&&cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw;}
 results.push({method,path,status:r.status});assert.equal(r.status,status,`${method} ${path}: ${raw.slice(0,500)}`);return {r,data};
}
try{
 // Each fresh fixture has the same IDs; never reuse Data Cache from a previous fixture.
 await rm(new URL('../.next/cache/fetch-cache',import.meta.url),{recursive:true,force:true});
 const db=start(['scripts/local-audit-db.mjs']);
 await waitUntil(()=>db.logs().includes('fixture ready'));
 const app=start(['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3100']);
 await waitUntil(()=>app.logs().includes('Ready'));
 for(const path of ['/account/reset','/mypage','/','/wiki?id=74','/wiki?id=74&path=1','/login','/register','/wiki/write?id=74','/wiki/write?path=1&id=74&title=Test'])await call('GET',path);
 for(const path of ['/api/bootstrap','/api/categories','/api/faq','/api/npcs?village_id=1','/api/head?village_id=1','/api/villages','/api/home/faqs','/api/home/popular','/api/home/search-keywords'])await call('GET',path);
 const npcVillage=(await call('GET','/api/npcs/1')).data;assert.equal(npcVillage.village_name,'테스트 마을');
 const aliasBefore=(await call('GET','/api/image/replacements')).data.aliases;
 assert.match(aliasBefore['images/1/http-old.png'],/http-new\.png$/);
 await call('GET','/api/image/replace?id=1',undefined,401,false);
 await call('POST','/api/image/replace',{},401,false);
 await call('POST','/api/image/upload/video',{action:'prepare'},401,false);
 await call('PATCH','/api/head/1',{},401,false);
 await call('PUT','/api/faq/1',{title:'bad'},401,false);
 await call('POST','/api/chat/publish',{type:'new-message',data:{}},401,false);
 await call('POST','/api/auth/recovery',{kind:'password',email:'invalid'},400,false);
 await call('POST','/api/auth/reset-password',{token:'invalid',newPassword:'LocalAudit123!'},400,false);
 await call('GET','/api/revision-requests/summary',undefined,401,false);
 const login=await call('POST','/api/auth/login',{username:'writer',password:'LocalAudit123!'});
 assert.equal(login.data.loggedIn,true);assert.equal(login.data.role,'writer');assert.ok(login.data.user.id);assert.equal(login.data.password_hash,undefined);
 cookie=login.r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 assert.equal((await call('GET','/api/auth/me')).data.role,'writer');
 const imageData=(await call('GET','/api/image/replace?id=1')).data;
 assert.deepEqual(imageData.variants,[]);assert.equal(imageData.versions,undefined);
 await call('GET','/api/image/replace?id=2',undefined,403);
 await call('PATCH','/api/image/replace',{id:1,expectedRevision:1,versionId:1},405);
 const previous=(await call('GET','/api/documents?id=74&fresh=1')).data;
 const statKeys=['damage','cooldown','hitCount','range','duration','heal',...Array.from({length:9},(_,i)=>`custom-${i+1}`)];
 const region={type:'collapsible',title:'접힌 영역',defaultOpen:false,children:[{type:'heading-two',children:[{text:'접힌 검색 목차'}]},{type:'paragraph',children:[{text:'HTTPSMOKE 고유검색문구'}]},{type:'weapon-card',weaponType:'hidden',name:'검증 무기',stats:statKeys.map((key,i)=>({key,label:`정보 ${i+1}`,summary:String(i+1),unit:'%',enabled:true,levels:[{levelLabel:'기본',value:String(i+1)}]})),children:[{text:''}]}]};
 const payload={...previous,content:[{type:'heading-one',children:[{text:'검증 목차'}]},region],expectedUpdatedAt:previous.updated_at};
 payload.saveRequestId=crypto.randomUUID();
 const saved=(await call('POST','/api/save',payload)).data;assert.equal(saved.id,74);
 const fresh=(await call('GET','/api/documents/74')).data;assert.match(JSON.stringify(fresh.content),/HTTPSMOKE/);assert.deepEqual(fresh.content[1],region);
 const replay=(await call('POST','/api/save',payload)).data;assert.deepEqual(replay,saved);
 await call('POST','/api/save',{...payload,saveRequestId:crypto.randomUUID()},409);
 const search=(await call('GET','/api/search?query=HTTPSMOKE')).data;assert.ok(search.some(d=>d.id===74));
 const headingSearch=(await call('GET','/api/search?query='+encodeURIComponent('접힌 검색 목차'))).data;assert.ok(headingSearch.some(d=>d.id===74 && d.section_dom_id==='heading-접힌-검색-목차--0'));
 const view=await call('POST','/api/view',{documentId:74,source:'search'});assert.equal(view.data.counted,true);
 cookie+='; '+view.r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 assert.equal((await call('POST','/api/view',{documentId:74,source:'search'})).data.counted,false);
 const sent=(await call('POST','/api/chat/send',{text:'local test'})).data;
 await call('POST','/api/chat/toggle-reaction',{message_id:sent.id,type:'like'});
 await call('POST','/api/chat/reaction',{id:sent.id,type:'dislike'});
 assert.ok((await call('GET','/api/chat/list')).data.messages.some(m=>m.id===sent.id));
 await call('PATCH','/api/head/1',{pictures:['https://example.test/local-fixture.png']});
 await call('PATCH','/api/villages/1',{name:'변경한 마을',icon:'/local.png'});
 await call('DELETE','/api/faq/1',undefined,403);
 const writerCookie=cookie;
 const inventory=(await call('GET','/api/image/inventory?folder=1')).data;
 assert.equal(inventory.total,2);assert.equal(inventory.items.length,2);
 const guestLogin=await call('POST','/api/auth/login',{username:'guest',password:'LocalAudit123!'});
 const guestCookie=guestLogin.r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');cookie=guestCookie;
 await call('POST','/api/image/upload/video',{action:'prepare'},403);
 const correction={documentId:74,kind:'error',description:'HTTP 검증용 오류 제보입니다. 실제 문서는 변경하지 않습니다.',clientRequestId:crypto.randomUUID()};
 const correctionId=(await call('POST','/api/revision-requests',correction,201)).data.id;
 assert.equal((await call('POST','/api/revision-requests',correction)).data.id,correctionId);
 await call('POST','/api/revision-requests',{...correction,clientRequestId:crypto.randomUUID()},409);
 assert.equal((await call('GET','/api/revision-requests')).data.items.length,1);
 await call('GET','/api/revision-requests?scope=manage',undefined,403);
 await call('GET','/api/image/inventory?scope=all',undefined,403);
 await call('GET','/api/revision-requests/summary',undefined,403);
 await call('DELETE','/api/auth/me',{password:'wrong',confirm:true},401);
 cookie=writerCookie;
 assert.equal((await call('GET','/api/revision-requests/summary')).data.pending,1);
 assert.ok((await call('GET','/api/revision-requests?scope=manage')).data.items.some(r=>Number(r.id)===correctionId));
 await call('PATCH','/api/revision-requests/'+correctionId,{expectedVersion:0,status:'reviewing',response:'확인 중입니다.'});
 await call('PATCH','/api/revision-requests/'+correctionId,{expectedVersion:0,status:'closed',response:'오래된 응답'},409);
 await call('PATCH','/api/revision-requests/'+correctionId,{expectedVersion:1,status:'resolved',response:'반영 결과를 확인해주세요.'});
 assert.equal((await call('GET','/api/revision-requests/summary')).data.pending,0);
 cookie=guestCookie;assert.equal((await call('GET','/api/revision-requests/'+correctionId)).data.status,'resolved');
 cookie=writerCookie;
 await call('PATCH','/api/profile/minecraft-name',{newName:'Writer'});
 const changedPassword=await call('PUT','/api/auth/password',{currentPassword:'LocalAudit123!',newPassword:'LocalAuditAfter123!'});
 const changedToken=changedPassword.r.headers.getSetCookie().find(c=>c.startsWith('token=')).split(';')[0];
 assert.equal((await call('GET','/api/auth/me')).data.loggedIn,false,'old cookie is revoked');
 await call('GET','/api/image/inventory?scope=all',undefined,401);
 cookie=changedToken;assert.equal((await call('GET','/api/auth/me')).data.role,'writer');
 await call('POST','/api/auth/logout-all',{currentPassword:'LocalAuditAfter123!'});
 assert.equal((await call('GET','/api/auth/me')).data.loggedIn,false);
 console.log(JSON.stringify({passed:results.length,results},null,2));
 await writeFile('/tmp/rdwiki-http-smoke.json',JSON.stringify({passed:results.length,results},null,2));
}catch(error){console.error(error);process.exitCode=1;}
finally{for(const p of processes.reverse()){p.kill('SIGTERM');await Promise.race([once(p,'exit'),new Promise(r=>setTimeout(r,3000))]);}await rm(new URL('../.next/cache/fetch-cache',import.meta.url),{recursive:true,force:true});}

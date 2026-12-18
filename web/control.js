import { formatNumber, subscribe } from './client.js';

const get = (id) => document.getElementById(id);
const nameField = get('name');
const waitingList = get('waiting-list');
const sourceUrl = get('source-url');
const message = get('message');
const fields = Object.fromEntries(['scale', 'speed', 'anchor', 'reducedMotion'].map((id) => [id, get(id)]));
const dirty = new Set();
let state;
let online = false;
let pending = false;
let renderedWaiting;
let noticeTimer;

sourceUrl.value = new URL('/overlay', location.href).href;

function notify(text, error = false) {
  window.clearTimeout(noticeTimer);
  message.textContent = text;
  message.dataset.error = error;
  message.hidden = false;
  if (!error) noticeTimer = setTimeout(() => { message.hidden = true; }, 4500);
}

function buttons() {
  const blocked = !online || !state || pending;
  get('add').disabled = blocked;
  get('demo').disabled = blocked || state.waiting.length > 96;
  get('next').disabled = blocked || !state.current;
  get('clear').disabled = blocked || !state.current;
  get('undo').disabled=blocked||!state.live.history.length;
  get('edit-current').disabled=blocked||!state.current;
  get('apply').disabled = blocked || dirty.size === 0;
  for (const button of waitingList.querySelectorAll('button')) button.disabled = blocked;
}

function connection(connected) {
  if (online !== connected || !state) {
    online = connected;
    const status = get('connection');
    status.dataset.online = online;
    status.querySelector('span').textContent = online ? 'เชื่อมต่อแล้ว' : 'กำลังเชื่อมต่อใหม่';
    buttons();
  }
}

function settingsView() {
  if (state) {
    for (const [id, field] of Object.entries(fields)) {
      if (dirty.has(id)) continue;
      if (field.type === 'checkbox') field.checked = state.settings[id];
      else field.value = state.settings[id];
    }
  }
  get('scale-value').value = fields.scale.value + '%';
  get('speed-value').value = fields.speed.value + '%';
}

function row(entry) {
  const item = document.createElement('li');
  const number = document.createElement('span');
  number.className = 'waiting-id';
  number.textContent = formatNumber(entry.number);
  const name = document.createElement('span');
  name.className = 'waiting-name';
  name.dir = 'auto';
  name.textContent = entry.name;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'secondary';
  remove.textContent = 'นำออก';
  remove.setAttribute('aria-label', 'นำคิว ' + formatNumber(entry.number) + ' ' + entry.name + ' ออก');
  remove.addEventListener('click', async () => {
    if (await send('remove', { number: entry.number }, 'นำคิวออกแล้ว')) {
      if (document.activeElement === document.body) get('next').focus();
    }
  });
  const info=document.createElement('div'); info.append(name);const q=document.createElement('p');q.className='question-text';q.textContent=entry.question||'ยังไม่มีคำถาม';info.append(q);const edit=document.createElement('button');edit.className='secondary compact';edit.textContent='แก้ไข';edit.onclick=()=>editQuestion(entry);const actions=document.createElement('div');actions.className='row-actions';actions.append(edit,remove);item.append(number, info, actions);
  return item;
}

function render(incoming) {
  if (state && state.revision > incoming.revision) return;
  state = incoming;
  const current = state.current;
  get('current-id').hidden = !current;
  get('current-id').textContent = current ? formatNumber(current.number) : '';
  get('current-name').textContent = current?.name ?? 'ยังไม่มีคิว';
  get('current-question').textContent=current?(current.question||'รอคำถามจากผู้ชม'):'';
  const waitingKey = JSON.stringify(state.waiting);
  if (waitingKey !== renderedWaiting) {
    renderedWaiting = waitingKey;
    waitingList.replaceChildren(...state.waiting.map(row));
    get('empty').hidden = state.waiting.length > 0;
    get('waiting-count').textContent = state.waiting.length + ' คิว';
  }
  settingsView();
  renderLive();
  buttons();
}

async function send(type, data, success) {
  if (!online || !state || pending) return false;
  pending = true;
  buttons();
  try {
    const response = await fetch('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, expectedRevision: state.revision, ...data }),
      signal: AbortSignal.timeout(6000),
    });
    const result = await response.json();
    if (!response.ok) {
      notify(result.error, true);
      return false;
    }
    render(result);
    notify(success);
    return true;
  } catch {
    notify('ไม่ได้รับผลตอบกลับ โปรดตรวจรายการคิวก่อนกดอีกครั้ง', true);
    return false;
  } finally {
    pending = false;
    buttons();
  }
}

get('add-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitted = nameField.value;
  if (await send('add', { name: submitted }, 'เพิ่มคิวแล้ว')) {
    if (nameField.value === submitted) nameField.value = '';
  }
  nameField.focus();
});
get('demo').addEventListener('click', () => send('demo', {}, 'เพิ่มคิวจำลอง 4 คนแล้ว'));
get('next').addEventListener('click', () => send('next', {}, 'จบคิวแล้ว'));
get('clear').addEventListener('click', () => {
  if (state?.current && window.confirm('ล้างคิวปัจจุบันและคิวที่รอทั้งหมดหรือไม่?')) {
    send('clear', {}, 'ล้างคิวแล้ว');
  }
});
for (const [id, field] of Object.entries(fields)) {
  field.addEventListener('input', () => {
    dirty.add(id);
    settingsView();
    buttons();
  });
}
get('settings-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const keys = [...dirty];
  const value = (id) => fields[id].type === 'checkbox' ? fields[id].checked
    : fields[id].type === 'range' ? Number(fields[id].value) : fields[id].value;
  const patch = Object.fromEntries(keys.map((id) => [id, value(id)]));
  if (await send('settings', { patch }, 'บันทึกการตั้งค่าแล้ว')) {
    for (const id of keys) {
      if (value(id) === patch[id]) dirty.delete(id);
    }
    settingsView();
    buttons();
  }
});
get('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(sourceUrl.value);
    notify('คัดลอก URL แล้ว');
  } catch {
    sourceUrl.select();
    notify('เลือก URL แล้ว กด Ctrl+C เพื่อคัดลอก');
  }
});
function editQuestion(entry){const text=prompt('แก้ไขคำถามของ '+entry.name,entry.question||'');if(text!==null)send('question-edit',{number:entry.number,text},'บันทึกคำถามแล้ว');}
get('edit-current').onclick=()=>state?.current&&editQuestion(state.current);
get('undo').onclick=()=>send('undo',{},'ย้อนคิวแล้ว');
function el(tag,text,cls){const n=document.createElement(tag);n.textContent=text??'';if(cls)n.className=cls;return n;}
function action(text,fn){const b=el('button',text,'secondary compact');b.type='button';b.onclick=fn;return b;}
function feed(id,items,make,empty){const root=get(id);root.replaceChildren(...(items.length?items.map(make):[el('p',empty,'muted')]));}
function renderLive(){const l=state.live;get('stat-current').textContent=state.current?formatNumber(state.current.number):'—';get('stat-wait').textContent=state.waiting.length;get('stat-done').textContent=l.history.length;get('stat-review').textContent=l.review.length;get('auto').checked=l.auto;
 feed('rules-list',l.rules,r=>{const div=el('div','','feed-row');div.append(el('span',r.gift+' · '+r.credits+' คิว'),action('ลบ',()=>send('remove-rule',{gift:r.gift},'ลบกฎแล้ว')));return div;},'ยังไม่มีกฎ');
 feed('review-list',l.review,r=>{const div=el('div','','feed-entry');div.append(el('strong',r.name+' · '+formatNumber(r.number)),el('p',r.text),action('ยืนยัน',()=>send('review-action',{id:r.id,accept:true},'บันทึกแล้ว')),action('ไม่ใช่คำถาม',()=>send('review-action',{id:r.id,accept:false},'ข้ามข้อความแล้ว')));return div;},'ไม่มีข้อความรอตรวจ');
 feed('history-list',l.history.slice(0,30),r=>{const div=el('div','','feed-entry');div.append(el('strong',formatNumber(r.number)+' '+r.name),el('p',r.question||'—'));return div;},'ยังไม่มีประวัติ');
 feed('event-list',l.events.slice(0,30),r=>{const div=el('div','','feed-entry');div.append(el('strong',r.name+' · '+(r.kind==='gift'?'ของขวัญ':'แชท')+' · '+(r.source==='tiktok'?'LIVE':'DEMO')),el('p',r.text),el('small',r.status,'tag'));return div;},'ยังไม่มีเหตุการณ์');}
get('auto').onchange=()=>send('auto',{enabled:get('auto').checked},'เปลี่ยนสถานะรับคิว');
get('rule-form').onsubmit=e=>{e.preventDefault();send('rule',{gift:get('rule-gift').value,credits:Number(get('rule-credit').value)},'บันทึกกฎแล้ว');};
function sim(type){const name=get('event-name').value.trim().replace(/^@/,'');if(!name)return notify('กรุณากรอกชื่อผู้ชม',true);const base={id:crypto.randomUUID(),userId:'demo:'+name.toLowerCase(),name:'@'+name,type,source:'demo'};if(type==='gift')Object.assign(base,{gift:get('event-gift').value.trim(),count:Number(get('event-count').value)});else base.text=get('event-text').value;send('live-event',{event:base},'รับเหตุการณ์จำลองแล้ว');}
get('gift-send').onclick=()=>sim('gift');get('event-form').onsubmit=e=>{e.preventDefault();sim('chat');};
async function liveApi(data){try{const res=await fetch('/api/live',data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});const v=await res.json();if(!res.ok)throw Error(v.error);get('live-status').textContent=v.state.toUpperCase();get('live-status').dataset.live=v.state;get('live-detail').textContent=(v.username?'@'+v.username+' · ':'')+(v.detail||({offline:'ยังไม่ได้เชื่อมต่อ',connecting:'กำลังเชื่อมต่อ',online:'รับเหตุการณ์ LIVE',error:'เชื่อมต่อไม่สำเร็จ'}[v.state]));get('connect-live').disabled=['connecting','online'].includes(v.state);get('disconnect-live').disabled=v.state==='offline';}catch(err){if(data)notify(err.message,true);}}
get('connect-form').onsubmit=e=>{e.preventDefault();liveApi({action:'connect',username:get('tiktok-name').value.trim()});};get('disconnect-live').onclick=()=>liveApi({action:'disconnect'});liveApi();setInterval(()=>liveApi(),2000);
get('export').onclick=()=>{const csv=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';const rows=[['คิว','ผู้ชม','คำถาม','ของขวัญ'],...state.live.history.map(r=>[r.number,r.name,r.question,r.gift])];const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='taro-history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
subscribe(render, connection);

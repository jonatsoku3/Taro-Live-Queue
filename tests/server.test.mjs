import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

async function fixture(t) {
  const { startServer } = await import('../server.mjs');
  const temp = await mkdtemp(join(tmpdir(), 'taro-test-'));
  const dataFile = join(temp, 'state.json');
  let app;
  async function restart() {
    if (app) await app.close();
    app = await startServer({ port: 0, dataFile });
  }
  t.after(async () => {
    if (app) await app.close();
    await rm(temp, { recursive: true, force: true });
  });
  await restart();
  const call = (path, options) => fetch(app.url + path, options);
  const state = async () => (await call('/api/state')).json();
  const command = async (type, fields = {}, revision) => {
    const expectedRevision = revision ?? (await state()).revision;
    const response = await call('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: app.url },
      body: JSON.stringify({ type, expectedRevision, ...fields }),
    });
    return { status: response.status, body: await response.json() };
  };
  return { call, state, command, restart };
}

test('serves the Thai controls and transparent overlay from loopback', async (t) => {
  const { call } = await fixture(t);
  assert.match(await (await call('/')).text(), /เพิ่มคิว/u);
  assert.match(await (await call('/overlay')).text(), /กำลังอ่าน/u);
  assert.equal((await call('/server.mjs')).status, 404);
});

test('serves the exact original master artwork', async (t) => {
  const { call } = await fixture(t);
  const image = await call('/assets/taro-master.png');
  assert.equal(image.headers.get('content-type'), 'image/png');
  const hash = createHash('sha256').update(Buffer.from(await image.arrayBuffer())).digest('hex');
  assert.equal(hash, '3ebeec2e6192052bd5e20c26fd2d92f5dae997c3be9cc8a9ca9d6b2e609e14f2');
});

test('adds Thai names, removes waiting entries, advances FIFO, and keeps IDs unique after clear', async (t) => {
  const { command, state } = await fixture(t);
  const first = await command('add', { name: '  คุณน้ำฝน  ' });
  assert.equal(first.body.current.name, 'คุณน้ำฝน');
  await command('add', { name: 'คุณพิมพ์ดาว' });
  await command('add', { name: 'คุณแก้มใส' });
  await command('remove', { number: 2 });
  assert.equal((await command('next')).body.current.number, 3);
  assert.equal((await command('next')).body.current, null);
  await command('demo');
  assert.equal((await state()).waiting.length, 3);
  await command('clear');
  assert.equal((await state()).waiting.length, 0);
  assert.equal((await command('add', { name: 'คุณมะลิ' })).body.current.number, 8);
});

test('rejects stale commands, invalid settings, and foreign origins', async (t) => {
  const { call, command, state } = await fixture(t);
  const revision = (await state()).revision;
  const results = await Promise.all([
    command('add', { name: 'ดาว' }, revision),
    command('add', { name: 'เดือน' }, revision),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  assert.equal((await command('settings', { patch: { scale: 500 } })).status, 400);
  assert.equal((await command('add', { name: ' ' })).status, 400);
  assert.equal((await call('/api/command', {
    method: 'POST',
    headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' },
    body: '{}',
  })).status, 403);
});

test('restores queue and settings after a restart and converges via event stream', async (t) => {
  const { call, command, state, restart } = await fixture(t);
  const stream = await call('/api/events', { signal: AbortSignal.timeout(4000) });
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffered = '';
  async function readEvent() {
    while (!buffered.includes('\n\n')) {
      const chunk = await reader.read();
      assert.equal(chunk.done, false);
      buffered += chunk.value;
    }
    const boundary = buffered.indexOf('\n\n');
    const event = buffered.slice(0, boundary);
    buffered = buffered.slice(boundary + 2);
    return JSON.parse(event.match(/^data: (.*)$/m)[1]);
  }
  try {
    assert.equal((await readEvent()).revision, 0);
    await command('add', { name: 'คุณจันทร์ 🌙' });
    assert.equal((await readEvent()).current.name, 'คุณจันทร์ 🌙');
    await command('settings', { patch: { scale: 72, anchor: 'left', reducedMotion: true } });
    const snapshot = await readEvent();
    await reader.cancel();
    await restart();
    assert.deepEqual(await state(), snapshot);
  } finally {
    await reader.cancel();
  }
});

test('gift rules, deduplication, per-user questions, and review', async(t)=>{
 const {command,state,restart}=await fixture(t);
 const event=(id,props)=>command('live-event',{event:{id,userId:'1234',name:'@mayy',...props}});
 const gift={type:'gift',gift:'โดนัท',count:2};
 await event('g1',gift);await event('g1',gift);assert.equal((await state()).waiting.length,1);
 await event('chat0',{type:'chat',text:'แฟนเก่าจะกลับมาไหม',userId:'999'});assert.equal((await state()).current.question,'');
 await event('chat1',{type:'chat',text:'วันนี้แม่หมอสวยมาก'});assert.equal((await state()).current.question,'');
 await event('chat2',{type:'chat',text:'แฟนเก่าจะกลับมาไหม'});assert.equal((await state()).current.question,'แฟนเก่าจะกลับมาไหม');
 await event('chat3',{type:'chat',text:'เขาคนนั้นค่ะ'});const review=(await state()).live.review[0];assert.equal(review.number,2);
 await command('review-action',{id:review.id,accept:true});assert.equal((await state()).waiting[0].question,'เขาคนนั้นค่ะ');
 await restart();await event('g1',gift);assert.equal((await state()).waiting.length,1);
 await command('next');assert.equal((await state()).live.history.length,1);await command('undo');assert.equal((await state()).current.number,1);
 await command('auto',{enabled:false});await event('g2',gift);assert.equal((await state()).waiting.length,1);
});
test('normalizes streak events and refuses events without reliable identity',async()=>{
 const {normalizeTikTok}=await import('../engine.mjs');const d={user:{userId:'1234567890123456789',uniqueId:'test'},common:{msgId:'m1'},giftId:99,giftType:1,repeatCount:3};
 assert.equal(normalizeTikTok('gift',{...d,repeatEnd:false}),null);assert.equal(normalizeTikTok('gift',{...d,repeatEnd:true}).count,3);
 assert.equal(normalizeTikTok('chat',{user:d.user,comment:'hello'}),null);
});

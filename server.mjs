import { initialLive, processLive, normalizeTikTok } from './engine.mjs';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const web = join(root, 'web');
const sampleNames = ['คุณมะลิ', 'คุณพิมพ์ดาว', 'คุณน้ำฝน', 'คุณจันทร์เจ้า'];
const defaults = { scale: 90, anchor: 'right', speed: 100, reducedMotion: false };
const segmenter = new Intl.Segmenter('th', { granularity: 'grapheme' });
const staticFiles = new Map([
  ['/', 'control.html'], ['/overlay', 'overlay.html'], ['/overlay.html', 'overlay.html'],
  ['/control.css', 'control.css'], ['/overlay.css', 'overlay.css'],
  ['/client.js', 'client.js'], ['/control.js', 'control.js'], ['/overlay.js', 'overlay.js'],
  ['/motion-art.js', 'motion-art.js'], ['/motion-masks.js', 'motion-masks.js'],
]);
const mime = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', png: 'image/png',
  ttf: 'font/ttf', woff2: 'font/woff2',
};

class CommandError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function settingsPatch(patch) {
  if (!patch || Object.getPrototypeOf(patch) !== Object.prototype) {
    throw new CommandError('รูปแบบการตั้งค่าไม่ถูกต้อง');
  }
  for (const [key, value] of Object.entries(patch)) {
    const valid = {
      scale: Number.isInteger(value) && value >= 45 && value <= 100,
      anchor: ['left', 'center', 'right'].includes(value),
      speed: Number.isInteger(value) && value >= 50 && value <= 150,
      reducedMotion: typeof value === 'boolean',
    };
    if (!Object.hasOwn(valid, key) || !valid[key]) {
      throw new CommandError('ค่าที่ตั้งอยู่นอกช่วงที่รองรับ');
    }
  }
  return patch;
}

function loadState(file) {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8'));
    const entries = [value.current, ...value.waiting].filter((entry) => entry !== null);
    if (value.version !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 0
      || !Number.isSafeInteger(value.nextNumber) || value.nextNumber < 1
      || !Array.isArray(value.waiting) || value.waiting.length > 100
      || (!value.current && value.waiting.length > 0)
      || entries.some((entry, index) => !entry || typeof entry.name !== 'string'
        || !Number.isSafeInteger(entry.number) || entry.number < 1 || entry.number >= value.nextNumber
        || (index > 0 && entry.number <= entries[index - 1].number))) {
      throw new Error('unexpected state structure');
    }
    value.settings = { ...defaults, ...settingsPatch(value.settings) };
    value.live = { ...initialLive(), ...value.live };
    return value;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return { version: 1, revision: 0, nextNumber: 1, current: null, waiting: [], settings: { ...defaults }, live: initialLive() };
    }
    throw new Error(`Cannot read saved queue at ${file}: ${error.message}`, { cause: error });
  }
}

function saveState(file, state) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify(state, null, 2), { encoding: 'utf8', flag: 'wx', flush: true });
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

function cleanName(value) {
  if (typeof value !== 'string') throw new CommandError('กรุณาใส่ชื่อผู้ชม');
  const name = value.normalize('NFC').replace(/\s+/gu, ' ')
    .replace(/[\p{Cc}\u200B\u202A-\u202E\u2060\u2066-\u2069]/gu, '').trim();
  if (!name || [...segmenter.segment(name)].length > 80) {
    throw new CommandError('กรุณาใส่ชื่อผู้ชม 1–80 ตัวอักษร');
  }
  return name;
}

function addNames(state, names) {
  const count = state.waiting.length + Number(Boolean(state.current));
  if (count + names.length > 101) throw new CommandError('คิวเต็มแล้ว', 409);
  for (const name of names) {
    const entry = { number: state.nextNumber++, name };
    if (state.current) state.waiting.push(entry);
    else state.current = entry;
  }
}

function applyCommand(state, command) {
  if (!command || typeof command !== 'object' || Array.isArray(command)) {
    throw new CommandError('ไม่พบคำสั่ง');
  }
  if (command.expectedRevision !== state.revision) {
    throw new CommandError('คิวเปลี่ยนจากอีกหน้าหนึ่ง โปรดตรวจสถานะแล้วกดอีกครั้ง', 409);
  }
  const next = structuredClone(state);
  switch (command.type) {
    case 'add':
      addNames(next, [cleanName(command.name)]);
      break;
    case 'demo':
      addNames(next, sampleNames);
      break;
    case 'next':
      if (!next.current) throw new CommandError('ยังไม่มีคิวปัจจุบัน', 409);
      next.live.history.unshift(next.current);
      next.live.history = next.live.history.slice(0, 500);
      next.current = next.waiting.shift() ?? null;
      break;
    case 'undo': {
      const prior = next.live.history[0];
      if (!prior || (next.current && prior.number >= next.current.number) || (!next.current && prior.number < next.nextNumber-1)) throw new CommandError('ย้อนคิวนี้ไม่ได้',409);
      if(next.waiting.length + Number(!!next.current) >= 101) throw new CommandError('คิวเต็ม',409);
      next.live.history.shift(); if(next.current)next.waiting.unshift(next.current);next.current=prior;break;
    }
    case 'remove': {
      const index = next.waiting.findIndex((entry) => entry.number === command.number);
      if (index === -1) throw new CommandError('ไม่พบคิวที่รออยู่', 409);
      next.waiting.splice(index, 1);
      break;
    }
    case 'clear':
      next.live.history = []; next.live.review = [];
      next.current = null;
      next.waiting = [];
      break;
    case 'settings':
      Object.assign(next.settings, settingsPatch(command.patch));
      break;
    default:
      processLive(next,command,(message)=>{throw new CommandError(message);});
  }
  next.revision++;
  return next;
}

async function readCommand(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new CommandError('ใช้ข้อมูลรูปแบบ JSON', 415);
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 8192) throw new CommandError('ข้อมูลยาวเกินกำหนด', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new CommandError('อ่านข้อมูลคำสั่งไม่ได้');
  }
}

function writeStream(client, chunk) {
  if (client.writableLength > 128 * 1024) client.destroy();
  else client.write(chunk);
}

function sendSnapshot(client, state) {
  writeStream(client, `id: ${state.revision}\ndata: ${JSON.stringify(state)}\n\n`);
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

export async function startServer({
  port = 18764,
  dataFile = join(root, 'data', 'state.json'),
} = {}) {
  let state = loadState(dataFile);
  const clients = new Set();
  const host = '127.0.0.1';
  let url;
  let connector=null; let generation=0; let liveStatus={state:'offline',username:'',detail:''};
  function commit(command){const next=applyCommand(state,{...command,expectedRevision:state.revision});saveState(dataFile,next);state=next;for(const client of clients)sendSnapshot(client,state);return state;}
  async function connectLive(username){
    if(connector)throw new CommandError('ตัดการเชื่อมต่อเดิมก่อน',409);
    if(!/^[a-zA-Z0-9._]{1,24}$/.test(username))throw new CommandError('ชื่อบัญชีไม่ถูกต้อง');
    const request=++generation;liveStatus={state:'connecting',username,detail:''};
    let local;try{const {TikTokLiveConnection,WebcastEvent}=await import('tiktok-live-connector');
      if(request!==generation||liveStatus.state!=='connecting')return;
      local=new TikTokLiveConnection(username,{processInitialData:false,enableExtendedGiftInfo:true});connector=local;
      for(const type of ['chat','gift'])local.on(WebcastEvent[type.toUpperCase()],d=>{if(connector!==local)return;try{const e=normalizeTikTok(type,d);if(e)commit({type:'live-event',event:{...e,source:'tiktok'}});}catch(err){console.error('LIVE event:',err.message);}});
      local.on('error',e=>{if(connector===local)liveStatus.detail=String(e?.message??e).slice(0,250);});
      local.on('disconnected',()=>{if(connector===local){connector=null;liveStatus.state='offline';}});
      await local.connect();if(connector===local)liveStatus.state='online';
    }catch(e){if(request===generation&&(connector===local||!connector)){connector=null;liveStatus={state:'error',username,detail:String(e.message).slice(0,250)};}try{local?.disconnect();}catch{} }
  }
  function disconnectLive(){generation++;const c=connector;connector=null;liveStatus={state:'offline',username:'',detail:''};try{c?.disconnect();}catch{} } 
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'self'",
      "style-src 'self' 'unsafe-inline'", "script-src 'self'", "form-action 'self'",
    ].join('; '));
    try {
      if (req.headers.host !== url.slice('http://'.length)) {
        return json(res, 403, { error: 'ใช้ที่อยู่ 127.0.0.1 ที่แสดงในหน้าต่าง Taro' });
      }
      const { pathname } = new URL(req.url, url);
      if(pathname==='/api/live' && req.method==='GET')return json(res,200,liveStatus);
      if(pathname==='/api/live' && req.method==='POST'){
        if(req.headers.origin!==url)throw new CommandError('เปิดคำสั่งจากหน้าควบคุม Taro',403);
        const c=await readCommand(req);
        if(c.action==='disconnect')disconnectLive();else if(c.action==='connect'){if(connector||liveStatus.state==='connecting')throw new CommandError('กำลังเชื่อมต่ออยู่',409);if(typeof c.username!=='string'||! /^[a-zA-Z0-9._]{1,24}$/.test(c.username.replace(/^@/,'')))throw new CommandError('ชื่อบัญชีไม่ถูกต้อง');void connectLive(c.username.replace(/^@/,''));}else throw new CommandError('คำสั่งไม่ถูกต้อง');
        return json(res,200,liveStatus);
      }
      if (pathname === '/api/command' && req.method === 'POST') {
        if (req.headers.origin !== url) throw new CommandError('เปิดคำสั่งจากหน้าควบคุม Taro', 403);
        const command = await readCommand(req);
        const next = applyCommand(state, command);
        saveState(dataFile, next);
        state = next;
        for (const client of clients) sendSnapshot(client, state);
        return json(res, 200, state);
      }
      if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'ไม่รองรับวิธีนี้' });
      if (pathname === '/api/state') return json(res, 200, state);
      if (pathname === '/api/events' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        req.socket.setNoDelay(true);
        clients.add(res);
        res.on('close', () => clients.delete(res));
        writeStream(res, 'retry: 1500\n');
        sendSnapshot(res, state);
        return;
      }
      const asset = /^\/assets\/[a-z0-9-]+\.(?:svg|png|ttf|woff2)$/.test(pathname) ? pathname.slice(1) : null;
      const file = staticFiles.get(pathname) ?? asset;
      if (!file) return json(res, 404, { error: 'ไม่พบหน้านี้' });
      let content;
      try {
        content = readFileSync(join(web, file));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return json(res, 404, { error: 'ไม่พบไฟล์นี้' });
      }
      res.writeHead(200, { 'Content-Type': mime[file.split('.').at(-1)], 'Content-Length': content.length });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (!(error instanceof CommandError)) console.error(error);
      if (!res.headersSent && !res.destroyed) {
        json(res, error.status ?? 500, {
          error: error.status ? error.message : 'บันทึกหรืออ่านข้อมูลไม่ได้ โปรดดูหน้าต่าง Taro',
          revision: state.revision,
        });
      }
    }
  });
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(port, host, accept);
  });
  url = `http://${host}:${server.address().port}`;
  const heartbeat = setInterval(() => {
    for (const client of clients) writeStream(client, ': heartbeat\n\n');
  }, 12000);
  return {
    url,
    async close() {
      disconnectLive();
      clearInterval(heartbeat);
      for (const client of clients) client.end();
      clients.clear();
      await new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      });
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const port = Number(process.env.TARO_PORT ?? 18764);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      throw new Error('TARO_PORT must be a whole number from 1024 to 65535.');
    }
    const app = await startServer({ port });
    console.log(`\nTaro Live Queue\nControls: ${app.url}/\nOBS:      ${app.url}/overlay\n\nKeep this window open during the stream. Ctrl+C stops Taro.\n`);
    const stop = async () => { await app.close(); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? 'Taro port is already in use. Reuse the open server or set TARO_PORT.' : error.message);
    process.exitCode = 1;
  }
}

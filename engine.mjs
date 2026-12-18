import {randomUUID} from 'node:crypto';
export const initialLive = () => ({rules:[{gift:'โดนัท',credits:1},{gift:'มาลัย',credits:1},{gift:'อุ้มใจ',credits:1},{gift:'น้ำหอม',credits:1}],events:[],seen:[],review:[],history:[],auto:true});
export function classify(text){
 const t=text.trim().toLowerCase();
 if (/^(ขข|!ถาม)\s*[/ :]/u.test(t)) return {kind:'question',question:t.startsWith('ขข/')?text.split('/').slice(2).join('/').trim()||text.replace(/^ขข\s*[/ :]+/,''):text.replace(/^!ถาม\s*[/ :]+/,'')};
 if (/คิว.{0,12}(ถึง|ไหน|ยัง|เท่าไหร่)|ถึงคิว|คิวที่เท่า/u.test(t)) return {kind:'queue'};
 if (/^(สวัสดี|หวัดดี|ขอบคุณ|555+|สวยมาก|แม่หมอสวย|ฝันดี|มาแล้ว|น่ารัก|กดใจ|[\p{Emoji}\s]+$)/u.test(t)||/กินข้าว|แม่หมอ.{0,10}(อยู่ไหน|อายุเท่าไหร่|ชื่ออะไร|สวย|น่ารัก)/u.test(t)) return {kind:'chat'};
 if (/(แฟน|คนรัก|ความรัก|คนเก่า|คนใหม่|คนคุย|งาน|เงิน|เรียน|สอบ|โชค|อนาคต|คู่แท้|เนื้อคู่|ดวง|กลับมา|คิดถึง|ความสัมพันธ์)/u.test(t)&&/(ไหม|มั้ย|หรือเปล่า|เมื่อไหร่|ยังไง|อย่างไร|หรือไม่|ได้ไหม|\?|จะ|อยากรู้|ขอดู)/u.test(t)) return {kind:'question',question:text};
 return {kind:'review'};
}
export function normalizeTikTok(type,d){
 const user=d.user??d;const u=user.userId??user.id??d.userId;
 if (!u||typeof u==='number'&&!Number.isSafeInteger(u)) return null;
 const base={userId:String(u),name:'@'+String(user.uniqueId??d.uniqueId??u).replace(/^@/,''),id:String(d.common?.msgId??d.msgId??d.messageId??'')};
 if (!base.id||base.id==='0') return null;
 if(type==='chat')return {...base,type,text:d.comment??''};
 const gt=d.giftDetails?.giftType??d.giftType??d.gift?.gift_type;
 if(Number(gt)===1&&!([true,1,'1'].includes(d.repeatEnd)))return null;
 return {...base,type:'gift',gift:String(d.giftId??''),giftName:String(d.giftDetails?.giftName??d.extendedGiftInfo?.name??d.giftName??''),count:Number(d.repeatCount??1)};
}
export function processLive(next,c,fail){
 const live=next.live; const safe=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
 if(c.type==='rule'){
  const gift=safe(c.gift,80); if(!gift||!Number.isInteger(c.credits)||c.credits<1||c.credits>20)fail('ระบุของขวัญและสิทธิ์ 1–20');
  const i=live.rules.findIndex(r=>r.gift===gift); if(i<0){if(live.rules.length>=100)fail('รายการกฎเต็ม');live.rules.push({gift,credits:c.credits});}else live.rules[i].credits=c.credits;return;
 }
 if(c.type==='remove-rule'){live.rules=live.rules.filter(r=>r.gift!==c.gift);return;}
 if(c.type==='auto'){if(typeof c.enabled!=='boolean')fail('ค่าไม่ถูกต้อง');live.auto=c.enabled;return;}
 if(c.type==='review-action'){
  const i=live.review.findIndex(r=>r.id===c.id);if(i<0)fail('ไม่พบข้อความ');const r=live.review[i];
  if(c.accept===true){const entry=[next.current,...next.waiting].find(e=>e&&e.number===r.number&&e.userId===r.userId&&!e.question);if(!entry)fail('คิวนี้ไม่มีสิทธิ์ว่างแล้ว');entry.question=r.text;}
  live.review.splice(i,1);return;
 }
 if(c.type==='question-edit'){
  const e=[next.current,...next.waiting].find(e=>e?.number===c.number);if(!e)fail('ไม่พบคิว');e.question=safe(c.text,500);return;
 }
 if(c.type!=='live-event')fail('ไม่รู้จักคำสั่งนี้');
 const event=c.event??{};const id=safe(event.id,180);const userId=safe(event.userId,180);const name=safe(event.name,80);const kind=event.type;
 if(!id||!userId||!name||!['gift','chat'].includes(kind))fail('ข้อมูลเหตุการณ์ไม่ครบ');
 if(live.seen.includes(id))return; // persisted deduplication within bounded recent history
 const log={id,userId,name,kind,time:new Date().toISOString(),source:event.source==='tiktok'?'tiktok':'demo'};
 if(kind==='gift'){
  const gift=safe(event.gift,80),giftName=safe(event.giftName,80),count=event.count;
  if(!gift||!Number.isSafeInteger(count)||count<1||count>10000)fail('ของขวัญไม่ถูกต้อง');
  const rule=live.rules.find(r=>r.gift===gift||r.gift===giftName); const credits=rule?rule.credits*count:0;
  log.text=`${giftName||gift} ×${count}`;log.status=!rule?'ไม่ตรงกฎ':!live.auto?'พักรับคิว':credits+next.waiting.length+Number(!!next.current)>101?'คิวเต็ม — ต้องตรวจสอบ':'เพิ่ม '+credits+' คิว';
  if(rule&&live.auto&&credits+next.waiting.length+Number(!!next.current)<=101){for(let i=0;i<credits;i++){const entry={number:next.nextNumber++,name,userId,question:'',gift:giftName||gift};if(next.current)next.waiting.push(entry);else next.current=entry;}}
 }else{
  const text=safe(event.text,500);if(!text)fail('ข้อความว่าง');log.text=text;
  const result=classify(text);const entry=[next.current,...next.waiting].find(e=>e&&e.userId===userId&&!e.question);
  if(result.kind==='queue')log.status='ถามสถานะคิว';else if(result.kind==='chat')log.status='พูดคุย';else if(!entry)log.status='ไม่มีสิทธิ์ว่าง';else if(result.kind==='question'){entry.question=result.question;log.status='บันทึกคิว #'+entry.number;}else{live.review.unshift({id:randomUUID(),number:entry.number,userId,name,text});live.review=live.review.slice(0,200);log.status='รอตรวจสอบ';}
 }
 live.seen.push(id);live.seen=live.seen.slice(-10000);live.events.unshift(log);live.events=live.events.slice(0,100);
}

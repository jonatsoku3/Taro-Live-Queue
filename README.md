# ![Taro Live Queue — A live reading queue for OBS](docs/neon/cover.svg?v=action1)

A live reading queue for streamers. The host manages viewers in a Thai control panel while OBS displays the current queue over the broadcast.

[Host controls](web/control.html) · [Queue engine](engine.mjs) · [Overlay](web/overlay.html) · [Portfolio](https://jonatsoku3.github.io/#project-taro)

<details>
<summary><strong>แนะนำโปรเจกต์ภาษาไทย</strong></summary>

ระบบจัดคิวดูไพ่ระหว่างไลฟ์ ผู้จัดรายการเพิ่มและเลื่อนคิวจากหน้าควบคุมภาษาไทย ส่วนผู้ชมเห็นชื่อและลำดับคิวผ่านภาพซ้อนใน OBS

</details>

## From the control panel to OBS

![Add a viewer → Advance queue → Show the name](docs/neon/flow.svg)

- **[Host controls](web/control.html)** · See how the host manages the waiting list.
- **[Queue engine](engine.mjs)** · Follow how the optional live connector normalizes events and classifies messages.
- **[Overlay](web/overlay.html)** · Inspect the browser view shown to the audience.

## Local setup

Use Node.js 22 or later. Run npm test to exercise the server tests and npm start for the local app. Saved queue state is excluded.

Start with the [version 2 guide](START-HERE-TH.txt) for the experimental TikTok connector and [server tests](tests/server.test.mjs). Try a fictional viewer name before going live.

---

> รุ่น 2.0: เริ่มจาก START-HERE-TH.txt สำหรับระบบคิวและ TikTok connector รุ่นทดลอง เอกสารด้านล่างอธิบาย Master รุ่นเดิม

## Taro Live Queue · Master Design

โอเวอร์เลย์คิวทาโรต์สำหรับ OBS พร้อมแผงควบคุมภาษาไทย ใช้ภาพ **กรอบ UI ไพ่ทาโรต์จักรวาลสีม่วงทอง.png** ขนาด 1131 × 1391 พิกเซลเป็นต้นฉบับ กรอบทอง เมฆ ลวดลายทั้งห้าช่อง ไพ่ พระจันทร์ ลูกแก้ว คริสตัล ดอกไม้ และรายละเอียดขอบโปร่งใสอยู่ในภาพเดิม ชื่อและเลขคิวจะแสดงทับเป็นข้อความที่อัปเดตได้

### เปิดใช้งานบน Windows

1. ติดตั้ง [Node.js](https://nodejs.org/) รุ่น 22 ขึ้นไปหากยังไม่มี แล้วแตก ZIP ออกทั้งโฟลเดอร์
2. ดับเบิลคลิก `Start-Taro.cmd` แล้วเปิด [แผงควบคุม](http://127.0.0.1:18764/) ในเบราว์เซอร์ เปิดหน้าต่าง Taro ค้างไว้ระหว่างใช้ OBS
3. ในแผงควบคุม กด **จำลองผู้ชม 4 คน** เพื่อซ้อม หรือพิมพ์ชื่อแล้วกด **เพิ่มคิว**

เปิดจาก Terminal ในโฟลเดอร์ที่แตกไฟล์ได้ด้วย `node server.mjs` โปรแกรมใช้ไฟล์และฟอนต์ในแพ็กทั้งหมด จึงไม่ต้องลงแพ็กเกจเพิ่มหรือใช้อินเทอร์เน็ตระหว่างทำงาน

### เพิ่มลง OBS

1. ใน **Sources** กด **+ → Browser** แล้วตั้งชื่อ **Taro Live Queue**
2. ให้ **Local file** เป็นปิด แล้วใส่ URL `http://127.0.0.1:18764/overlay` หรือคัดลอก URL จากแผงควบคุม
3. ตั้ง **Width** และ **Height** ให้ตรงกับ **Base (Canvas) Resolution** เช่น **1920 × 1080** หรือ **1080 × 1920** วาง Browser Source ไว้เหนือกล้องหรือพื้นหลังในรายการ Sources
4. ใช้ **ขนาด** และ **ตำแหน่ง** ในแผงควบคุมแล้วกด **บันทึกการตั้งค่า** ค่าเริ่มต้นอยู่ด้านขวาที่ 90% ของขนาดที่พอดีกับพื้นที่ และกรอบจะรักษาสัดส่วนเดิม
5. กด **จบคิวนี้** แล้วดูชื่อใน OBS เปลี่ยนก่อนเริ่มไลฟ์ กด **ลดการเคลื่อนไหว** และบันทึกหากต้องการภาพนิ่งพร้อมข้อความสด

แอนิเมชันใช้ WebGL ใน Browser Source หาก WebGL ใช้งานไม่ได้ ระบบจะแสดงภาพนิ่งต้นฉบับและอัปเดตคิวต่อได้ ตรวจว่า **Browser Source Hardware Acceleration** เปิดอยู่ใน OBS หากภาพนิ่งทั้งที่ไม่ได้เปิดโหมดลดการเคลื่อนไหว การตั้งค่าลดการเคลื่อนไหวของระบบก็มีผลกับโอเวอร์เลย์เช่นกัน ดูตัวเลือกของ Source ได้ใน [คู่มือ OBS Browser Source](https://obsproject.com/kb/browser-source)

### ควบคุมคิว

- คนแรกเป็นคิวที่กำลังอ่าน คนถัดไปรอเรียงตามลำดับเข้า โอเวอร์เลย์แสดงคิวปัจจุบันและผู้รอสูงสุด 4 คนพร้อมจำนวนที่เหลือ
- **จบคิวนี้** เรียกคนถัดไป **นำออก** ใช้กับคิวที่รอ รายชื่อเต็มจะอยู่ในแผงควบคุมเมื่อชื่อยาวเกินช่องในโอเวอร์เลย์
- **ล้างคิวทั้งหมด** มีขั้นยืนยันและจะล้างทั้งคิวปัจจุบันและที่รอ เลขคิวจะนับต่อ
- คิวและค่าตั้งถูกเก็บใน `data/state.json` หลังมีการเปลี่ยนแปลง ใช้ Taro หนึ่งโปรแกรมต่อหนึ่งโฟลเดอร์ หากต้องการเริ่มเลขจาก 001 ให้ปิด Taro แล้วเปลี่ยนชื่อไฟล์ข้อมูลเดิมเพื่อเก็บสำรองก่อนเปิดใหม่
- หาก Taro หยุดชั่วคราว หน้าที่เปิดค้างจะแสดงสถานะล่าสุด และเชื่อมต่อใหม่เองเมื่อโปรแกรมกลับมาที่พอร์ตเดิม

หากพอร์ต 18764 ถูกใช้งาน ให้ปิด Taro ตัวเก่าหรือเปิด PowerShell ในโฟลเดอร์แล้วรันทีละบรรทัด จากนั้นใช้ URL ใหม่ที่แสดงขึ้นทั้งในเบราว์เซอร์และ OBS

```powershell
$env:TARO_PORT = '18765'
node server.mjs
```

### ต้นฉบับและเลเยอร์เคลื่อนไหว

| ไฟล์ | หน้าที่ |
| --- | --- |
| `web/assets/taro-master.png` | ต้นฉบับที่แนบ คงข้อมูลไฟล์และแชนเนลความโปร่งใส |
| `web/motion-masks.js` | ขอบเขตเอฟเฟกต์ของไพ่ 5 ใบด้านบน พัดไพ่ด้านล่าง เมฆซ้าย–ขวาใน 5 ช่อง ดาว พระจันทร์ ลูกแก้ว และแนวกรอบ |
| `web/motion-art.js` | แอนิเมชันจากพิกเซลต้นฉบับ ไล่แสงไปตามแนวกรอบและแยกจังหวะของแต่ละส่วน |
| `web/overlay.html`, `web/overlay.css`, `web/overlay.js` | ขนาด ตำแหน่ง ข้อความไทย และผลคิวใน Browser Source |
| `web/control.html`, `web/control.js`, `server.mjs` | แผงควบคุม บันทึกคิว และส่งสถานะถึง OBS แบบเรียลไทม์ |

เอฟเฟกต์ขยับพิกเซลเฉพาะบริเวณที่เห็น และกันพื้นที่ด้านหน้าไว้ตามขอบงานเดิม เช่น ดอกไม้ ฐานลูกแก้ว และคริสตัล ส่วนไพ่และวัตถุที่ถูกบังใน PNG ไม่มีข้อมูลภาพเบื้องหลังให้แยก ฐานภาพจึงคงส่วนซ้อนทับเดิมไว้

ฟอนต์ในแพ็กคือ [Noto Sans Thai](https://github.com/google/fonts/tree/main/ofl/notosansthai) และ [Cinzel](https://github.com/google/fonts/tree/main/ofl/cinzel) มีไฟล์ใบอนุญาต OFL ของทั้งสองฟอนต์ใน `web/assets`

### การตรวจสอบ

- ตรวจ SHA-256 ของ PNG ในแพ็กเทียบกับไฟล์แนบ และเทียบภาพเรนเดอร์ที่ปิดข้อความและแอนิเมชันกับ Master ที่ขนาด 1131 × 1391 พิกเซล ตรวจซ้ำได้ที่ `/overlay?art=1` ในเบราว์เซอร์ที่ตั้งขนาดหน้าต่างเท่าต้นฉบับ
- ตรวจใน Chrome ที่ 1920 × 1080 และ 1080 × 1920 รวมถึงชื่อไทยยาว เพิ่มคิว เลื่อนคิว นำคิวออก ล้างคิว ปรับขนาด ตำแหน่ง ความเร็ว ลดการเคลื่อนไหว และการเชื่อมต่อใหม่หลังเปิดโปรแกรมซ้ำ
- ตรวจใน OBS Studio 33.0.3 บน Windows ที่ 1920 × 1080 โดยวาง Source เหนือฉากสี ตรวจความโปร่งใส การเปลี่ยนคิว และความเคลื่อนไหวระหว่างที่คิวคงเดิม
- รันชุดตรวจฝั่งโปรแกรมได้ด้วย `node --test tests/server.test.mjs`

เฟสนี้รองรับการจัดคิวบนเครื่องและเหตุการณ์จำลอง การรับของขวัญและคอมเมนต์จาก TikTok ยังไม่ได้เชื่อมต่อ และยังไม่ได้วัดอัตราเฟรมระหว่างออกอากาศ.

---

[← jonatsoku3](https://github.com/jonatsoku3) &nbsp; · &nbsp; **09 / 13** &nbsp; · &nbsp; [All projects →](https://jonatsoku3.github.io/#work)

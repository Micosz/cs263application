<div align="center">

<img src="public/tu-seal.png" alt="ตรามหาวิทยาลัยธรรมศาสตร์" width="88">

# ระบบจัดการและติดตามครุภัณฑ์ พร้อมการแจ้งเตือนผ่าน LINE

โครงงานรายวิชา **CS263 Software Requirement Specification** · กลุ่ม 5 (ภาคพิเศษ)<br>
สาขาวิชาวิทยาการคอมพิวเตอร์ มหาวิทยาลัยธรรมศาสตร์

**[🌐 เปิดเว็บแอป](https://cs263application.vercel.app)** · **[🎞️ เปิดสไลด์นำเสนอ](https://cs263application.vercel.app/slides)** · **[📄 รายงานฉบับสมบูรณ์ (PDF)](docs/report/5_finalProject_report.pdf)**

</div>

---

## เกี่ยวกับโครงงาน

การย้ายหรือส่งต่อครุภัณฑ์ระหว่างปีที่ไม่ได้บันทึกอย่างต่อเนื่อง ทำให้ข้อมูลใน Excel ไม่ตรงกับสถานที่ตั้งและผู้รับผิดชอบจริง
ระบบนี้ให้ผู้รับผิดชอบดูรายการและประวัติ ย้ายห้อง ส่งต่อ และทบทวนข้อมูลผ่านเว็บที่ใช้บนมือถือได้
ผู้รับคนใหม่ตอบรับหรือปฏิเสธคำขอบนเว็บ และได้รับแจ้งเตือนผ่าน LINE

## เอกสารและไฟล์ทั้งหมด

| หมวด | ไฟล์ |
|---|---|
| 📄 **รายงานปลายภาค** | [PDF](docs/report/5_finalProject_report.pdf) · [Word](docs/report/5_finalProject_report.docx) |
| 📄 รายงานกลางภาค | [PDF](docs/report/%E0%B8%A0%E0%B8%B2%E0%B8%84%E0%B8%9E%E0%B8%B4%E0%B9%80%E0%B8%A8%E0%B8%A9_5_midProject_report.pdf) · [Word ส่วนที่ 1](docs/report/CS263_Report_Part1.docx) |
| 🎞️ สไลด์ | [เปิดบนเว็บ](https://cs263application.vercel.app/slides), [ไฟล์ HTML](public/slides/index.html), [**PDF ปลายภาค**](docs/slides/%E0%B8%A0%E0%B8%B2%E0%B8%84%E0%B8%9E%E0%B8%B4%E0%B9%80%E0%B8%A8%E0%B8%A9_5_finalProject_slide.pdf), [PDF กลางภาค](docs/slides/%E0%B8%A0%E0%B8%B2%E0%B8%84%E0%B8%9E%E0%B8%B4%E0%B9%80%E0%B8%A8%E0%B8%A9_5_midProject_slide.pdf) |
| 🧩 แผนภาพ | [Part 1](docs/report/diagrams/Part1) (Context, Feature Tree, BOM, ก้างปลา) · [Part 2](docs/report/diagrams/Part2) (Architecture, ERD, Use Case) |
| 🎨 ดีไซน์หน้าจอ | [ภาพจาก Figma](docs/figma) |
| 📝 การบ้าน | [Homework 1](docs/homework) (UCD, PUC, UCS) |
| 📋 รายละเอียดงาน | [กลางภาค](docs/course/%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%A5%E0%B8%B0%E0%B9%80%E0%B8%AD%E0%B8%B5%E0%B8%A2%E0%B8%94%E0%B8%81%E0%B8%A5%E0%B8%B2%E0%B8%87%E0%B8%A0%E0%B8%B2%E0%B8%84.pdf) · [ปลายภาค](docs/course/%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%A5%E0%B8%B0%E0%B9%80%E0%B8%AD%E0%B8%B5%E0%B8%A2%E0%B8%94%E0%B8%9B%E0%B8%A5%E0%B8%B2%E0%B8%A2%E0%B8%A0%E0%B8%B2%E0%B8%84.pdf) |

> ดาวน์โหลดทั้งหมดในครั้งเดียว: ปุ่ม **Code → Download ZIP** ด้านบน หรือ `git clone https://github.com/Micosz/cs263application.git`

## สมาชิกกลุ่ม 5

| ชื่อ – นามสกุล |
|---|
| กิติบดิณ เฮงมงคลสกุล |
| ชนกานต์ คงรัชตภิญโญ |
| ศุภวิชญ์ ไม้จัตุรัส |
| สหรัฐ อุดมวัฒน์ทวี |
| สุทธิพจน์ สุวรรณสุทธิ์ |
| เสฎฐวุฒิ วิจิตรศิลป์ |

## โครงสร้าง repository

```
├── docs/
│   ├── report/        รายงาน (PDF, Word) และ diagrams/
│   ├── slides/        สไลด์ PDF และบันทึกไฟล์สไลด์
│   ├── figma/         ภาพหน้าจอจาก Figma
│   ├── homework/      การบ้าน UCD, PUC, UCS
│   ├── course/        รายละเอียดงานจากรายวิชา
│   ├── DEVELOPMENT.md คู่มือรันและ deploy เว็บแอป
│   └── LINE_SETUP.md  คู่มือตั้งค่า LINE
├── public/slides/     สไลด์นำเสนอ (เปิดที่ /slides)
├── src/               โค้ดเว็บแอป (Next.js)
└── drizzle/           migration ฐานข้อมูล
```

## สำหรับนักพัฒนา

เว็บแอปเขียนด้วย Next.js + TypeScript, PostgreSQL + Drizzle ORM และเข้าสู่ระบบด้วย LINE
วิธีรันในเครื่อง ทดสอบ และ deploy ขึ้น Vercel อยู่ใน **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)** ส่วนการตั้งค่า LINE อยู่ใน **[docs/LINE_SETUP.md](docs/LINE_SETUP.md)**

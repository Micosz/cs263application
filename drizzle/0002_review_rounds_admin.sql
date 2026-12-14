ALTER TABLE "notifications" ADD COLUMN "round_id" integer;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_round_id_review_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."review_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_round_kind_recipient_uq" ON "notifications" USING btree ("round_id","kind","recipient_id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_subject_ck" CHECK (num_nonnulls("notifications"."request_id", "notifications"."round_id") = 1);--> statement-breakpoint
ALTER TABLE "review_rounds" ADD CONSTRAINT "review_rounds_range_ck" CHECK ("review_rounds"."ends_at" > "review_rounds"."starts_at");--> statement-breakpoint
-- เขียนเพิ่มเอง (drizzle-kit ยังสร้าง EXCLUDE ไม่ได้): รอบทบทวนห้ามมีช่วงเวลาซ้อนกัน
-- ช่วงเวลาแบบครึ่งเปิด [starts_at, ends_at) รอบที่ต่อกันพอดีจึงไม่นับว่าซ้อน
-- ใช้ GiST กับ tstzrange อย่างเดียว ไม่ต้องติดตั้ง btree_gist
-- ถ้าฐานข้อมูลเดิมมีรอบที่ซ้อนกันอยู่ คำสั่งนี้จะไม่ผ่าน ให้แก้ช่วงเวลาของรอบเหล่านั้นก่อนแล้วรัน db:migrate ใหม่
ALTER TABLE "review_rounds" ADD CONSTRAINT "review_rounds_no_overlap" EXCLUDE USING gist (tstzrange("starts_at", "ends_at", '[)') WITH &&);

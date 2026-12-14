import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** สาขา/หน่วยงาน — ใช้กำหนดว่าใครเห็นครุภัณฑ์ห้องไหนได้ */
export const departments = pgTable("departments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** ชื่อผู้ใช้ TU เช่น aree.s */
  username: text("username").notNull().unique(),
  /** ชื่อที่แสดง เช่น "คุณอารีย์ สุขใจ" */
  fullName: text("full_name").notNull(),
  position: text("position").notNull().default(""),
  departmentId: integer("department_id")
    .notNull()
    .references(() => departments.id),
  /** staff = บุคลากรทั่วไป, admin = ผู้ดูแลระบบ (เห็นครุภัณฑ์ทุกสาขา) */
  role: text("role", { enum: ["staff", "admin"] }).notNull().default("staff"),
  avatarBg: text("avatar_bg").notNull().default("#E3E3EA"),
  avatarFg: text("avatar_fg").notNull().default("#3A3A48"),
  active: boolean("active").notNull().default(true),
  /** LINE userId (sub ใน ID token) ของบัญชีที่ผูกไว้ */
  lineUserId: text("line_user_id").unique(),
  lineDisplayName: text("line_display_name"),
  lineLinkedAt: timestamp("line_linked_at", { withTimezone: true }),
  /** รหัสเชื่อมบัญชีแบบใช้ครั้งเดียว (เก็บเป็น SHA-256) ออกโดยผู้ดูแลระบบ */
  linkCodeHash: text("link_code_hash"),
  linkCodeExpiresAt: timestamp("link_code_expires_at", { withTimezone: true }),
  linkFailedAttempts: integer("link_failed_attempts").notNull().default(0),
  notifyReview: boolean("notify_review").notNull().default(true),
  notifyResult: boolean("notify_result").notNull().default(true),
  createdAt: createdAt(),
});

export const rooms = pgTable(
  "rooms",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull().default(""),
    departmentId: integer("department_id")
      .notNull()
      .references(() => departments.id),
    /**
     * false = ปิดการใช้งาน (แทนการลบ เพราะประวัติอ้างถึงห้องนี้) เลือกเป็นห้องปลายทางไม่ได้
     * ปิดได้เมื่อไม่มีครุภัณฑ์ที่ยังไม่จำหน่ายอยู่ในห้อง และไม่มีคำขอที่รอย้ายเข้าห้องนี้
     */
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("rooms_department_code_uq").on(t.departmentId, t.code)],
);

export const assetTypes = pgTable("asset_types", {
  key: text("key").primaryKey(),
  label: text("label").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** เลขครุภัณฑ์ เช่น 7440-001-0012/66 */
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    typeKey: text("type_key")
      .notNull()
      .references(() => assetTypes.key),
    roomId: integer("room_id")
      .notNull()
      .references(() => rooms.id),
    /** ผู้รับผิดชอบปัจจุบัน */
    custodianId: uuid("custodian_id")
      .notNull()
      .references(() => users.id),
    /**
     * จำหน่ายออกแล้ว (ไม่ลบ เพื่อให้ประวัติยังอยู่) — ไม่แสดงในรายการปกติ ย้าย/ส่งต่อ/ทบทวนไม่ได้
     * ห้องและผู้รับผิดชอบคงค่า ณ วันที่จำหน่ายไว้
     */
    disposedAt: timestamp("disposed_at", { withTimezone: true }),
    disposedReason: text("disposed_reason"),
    disposedBy: uuid("disposed_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("assets_custodian_idx").on(t.custodianId),
    index("assets_room_idx").on(t.roomId),
  ],
);

export const TRANSFER_STATUSES = [
  "pending",
  "accepted",
  "rejected",
  "cancelled",
] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

/** คำขอส่งต่อผู้รับผิดชอบ (อาจย้ายห้องพร้อมกันเมื่อผู้รับตอบรับ) */
export const transferRequests = pgTable(
  "transfer_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** เลขลำดับสำหรับเลขที่คำขอ R-2569-0001 */
    seq: serial("seq").notNull().unique(),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id),
    fromUserId: uuid("from_user_id")
      .notNull()
      .references(() => users.id),
    toUserId: uuid("to_user_id")
      .notNull()
      .references(() => users.id),
    /** ห้องตอนส่งคำขอ */
    fromRoomId: integer("from_room_id")
      .notNull()
      .references(() => rooms.id),
    /** ห้องใหม่เมื่อผู้รับตอบรับ (null = ไม่ย้ายห้อง) */
    toRoomId: integer("to_room_id").references(() => rooms.id),
    reason: text("reason").notNull(),
    status: text("status", { enum: TRANSFER_STATUSES })
      .notNull()
      .default("pending"),
    responseReason: text("response_reason"),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    createdAt: createdAt(),
  },
  (t) => [
    // ครุภัณฑ์หนึ่งชิ้นมีคำขอที่รอตอบได้ครั้งละหนึ่งคำขอเท่านั้น
    uniqueIndex("transfer_one_pending_per_asset")
      .on(t.assetId)
      .where(sql`${t.status} = 'pending'`),
    index("transfer_to_user_idx").on(t.toUserId, t.status),
    index("transfer_from_user_idx").on(t.fromUserId, t.status),
  ],
);

export const EVENT_KINDS = [
  /** ผู้ดูแลระบบเพิ่มเข้าระบบ (จากหน้าแอดมินหรือนำเข้า CSV) */
  "created",
  "room_moved",
  "transfer_requested",
  "transfer_accepted",
  "transfer_rejected",
  "transfer_cancelled",
  "reviewed",
  /** ผู้ดูแลระบบเปลี่ยนผู้รับผิดชอบโดยตรง (ไม่ผ่านคำขอส่งต่อ) */
  "custodian_changed",
  /** ผู้ดูแลระบบจำหน่ายออก */
  "disposed",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const REVIEW_RESULTS = ["ok", "broken", "missing"] as const;
export type ReviewResult = (typeof REVIEW_RESULTS)[number];

/** ประวัติของครุภัณฑ์ (append-only ยกเว้นผลทบทวนที่แก้ได้ในรอบเดียวกัน) */
export const assetEvents = pgTable(
  "asset_events",
  {
    id: serial("id").primaryKey(),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id),
    kind: text("kind", { enum: EVENT_KINDS }).notNull(),
    /** ผู้ทำรายการ */
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    fromRoomId: integer("from_room_id").references(() => rooms.id),
    toRoomId: integer("to_room_id").references(() => rooms.id),
    fromUserId: uuid("from_user_id").references(() => users.id),
    toUserId: uuid("to_user_id").references(() => users.id),
    reason: text("reason"),
    requestId: uuid("request_id").references(() => transferRequests.id),
    reviewResult: text("review_result", { enum: REVIEW_RESULTS }),
    /** กันบันทึกซ้ำเมื่อกดยืนยันซ้ำ */
    idempotencyKey: text("idempotency_key").unique(),
    createdAt: createdAt(),
  },
  (t) => [
    index("asset_events_asset_idx").on(t.assetId, t.createdAt),
    uniqueIndex("asset_events_request_kind_uq").on(t.requestId, t.kind),
  ],
);

/**
 * รอบทบทวน: ช่วงเวลาแบบครึ่งเปิด [starts_at, ends_at) คือเปิดตั้งแต่ starts_at และปิดเมื่อถึง ends_at
 * รอบต่อกันพอดีได้ (รอบหนึ่งปิดเวลาเดียวกับที่อีกรอบเปิด) แต่ซ้อนกันไม่ได้
 * กันซ้อนด้วย exclusion constraint review_rounds_no_overlap (GiST บน tstzrange) ที่เขียนเพิ่มเองในไฟล์ migration
 * เพราะ drizzle-kit ยังสร้าง EXCLUDE ไม่ได้
 */
export const reviewRounds = pgTable(
  "review_rounds",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  },
  (t) => [check("review_rounds_range_ck", sql`${t.endsAt} > ${t.startsAt}`)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: serial("id").primaryKey(),
    roundId: integer("round_id")
      .notNull()
      .references(() => reviewRounds.id),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id),
    reviewerId: uuid("reviewer_id")
      .notNull()
      .references(() => users.id),
    result: text("result", { enum: REVIEW_RESULTS }).notNull(),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("reviews_round_asset_uq").on(t.roundId, t.assetId)],
);

export const NOTIFICATION_STATUSES = [
  "pending",
  "sent",
  "failed",
  "skipped",
] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const NOTIFICATION_KINDS = [
  "transfer_requested",
  "transfer_accepted",
  "transfer_rejected",
  "review_round_opened",
  "review_round_reminder",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
/** แจ้งเตือนของคำขอส่งต่อ (ผูกกับ request_id) */
export type TransferNotificationKind = Extract<NotificationKind, `transfer_${string}`>;
/** แจ้งเตือนของรอบทบทวน (ผูกกับ round_id) */
export type RoundNotificationKind = Extract<NotificationKind, `review_round_${string}`>;

/** บันทึกผลการส่งข้อความ LINE ตามจริง */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id").references(() => transferRequests.id),
    /** รอบทบทวนของแจ้งเตือนเปิดรอบ/เตือนก่อนปิด (แถวหนึ่งผูกกับคำขอหรือรอบอย่างใดอย่างหนึ่ง) */
    roundId: integer("round_id").references(() => reviewRounds.id),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => users.id),
    kind: text("kind", { enum: NOTIFICATION_KINDS }).notNull(),
    channel: text("channel").notNull().default("line"),
    status: text("status", { enum: NOTIFICATION_STATUSES })
      .notNull()
      .default("pending"),
    error: text("error"),
    httpStatus: integer("http_status"),
    payload: jsonb("payload"),
    /** X-Line-Retry-Key กันส่งซ้ำเมื่อส่งใหม่ */
    retryKey: uuid("retry_key").notNull().defaultRandom(),
    attempts: integer("attempts").notNull().default(0),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("notifications_request_kind_recipient_uq").on(
      t.requestId,
      t.kind,
      t.recipientId,
    ),
    // หนึ่งแถวต่อ (รอบ, ประเภท, ผู้รับ) — ส่งซ้ำไม่ซ้ำคน (request_id เป็น null จึงไม่ชนกับ index ด้านบน)
    uniqueIndex("notifications_round_kind_recipient_uq").on(t.roundId, t.kind, t.recipientId),
    check("notifications_subject_ck", sql`num_nonnulls(${t.requestId}, ${t.roundId}) = 1`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 ของ token ใน cookie */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    via: text("via", { enum: ["line", "liff", "dev"] }).notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/**
 * บันทึกการทำงานของผู้ดูแลระบบ (append-only) ว่าใครทำอะไรกับอะไร เมื่อไร
 * ใช้ร่วมกันทุกหน้าแอดมิน: เขียนผ่าน logAdminAction() ใน transaction เดียวกับการเปลี่ยนแปลง
 * ห้ามเก็บความลับ เช่น รหัสเชื่อมบัญชี
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: serial("id").primaryKey(),
    /** ผู้ดูแลระบบที่ทำรายการ (null = สคริปต์บนเซิร์ฟเวอร์ เช่น make-admin, link-code) */
    actorId: uuid("actor_id").references(() => users.id),
    /** รหัสการกระทำ เช่น user.create, user.link_code (ป้ายภาษาไทยอยู่ที่ src/services/audit.ts) */
    action: text("action").notNull(),
    /** ชนิดของสิ่งที่ถูกแก้ เช่น user, room, asset, review_round */
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    /** ชื่อที่อ่านได้ของสิ่งที่ถูกแก้ ณ ตอนทำรายการ เช่น "คุณอารีย์ สุขใจ (aree.s)" */
    targetLabel: text("target_label").notNull().default(""),
    /** รายละเอียดเพิ่มเติม เช่น ค่าก่อน/หลังแก้ */
    details: jsonb("details"),
    createdAt: createdAt(),
  },
  (t) => [
    index("admin_audit_log_created_idx").on(t.createdAt),
    index("admin_audit_log_target_idx").on(t.targetType, t.targetId, t.createdAt),
  ],
);

export type User = typeof users.$inferSelect;
export type Asset = typeof assets.$inferSelect;
export type Room = typeof rooms.$inferSelect;
export type AssetType = typeof assetTypes.$inferSelect;
export type TransferRequest = typeof transferRequests.$inferSelect;
export type AdminAuditLog = typeof adminAuditLog.$inferSelect;
export type ReviewRound = typeof reviewRounds.$inferSelect;

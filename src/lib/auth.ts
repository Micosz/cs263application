import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { User } from "@/db/schema";
import { isAdmin } from "@/services/permissions";
import { Errors } from "./errors";
import { readSessionUser } from "./session";

/** ผู้ใช้ปัจจุบันจาก session (อ่านฐานข้อมูลครั้งเดียวต่อ request) */
export const getCurrentUser = cache(readSessionUser);

/** ใช้ในหน้าเว็บ: ถ้ายังไม่ล็อกอิน พาไปหน้าเข้าสู่ระบบแล้วกลับมาหน้าเดิม */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    const path = (await headers()).get("x-pathname") || "/";
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }
  return user;
}

/** ใช้ใน Route Handler: ตรวจ session ทุกครั้งที่ server */
export async function requireApiUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw Errors.unauthenticated();
  return user;
}

/**
 * ใช้ในหน้าแอดมิน (/admin/**) ทุกหน้า: ยังไม่ล็อกอิน → หน้าเข้าสู่ระบบ, ไม่ใช่ผู้ดูแลระบบ → 404
 * (ตอบ 404 แทน 403 เพื่อไม่บอกว่ามีหน้านี้อยู่ และไม่ render ข้อมูลแอดมินใด ๆ)
 */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (!isAdmin(user)) notFound();
  return user;
}

/** ใช้ใน Route Handler ของแอดมิน (/api/admin/**): 401 ถ้ายังไม่ล็อกอิน, 403 ถ้าไม่ใช่ผู้ดูแลระบบ */
export async function requireApiAdmin(): Promise<User> {
  const user = await requireApiUser();
  if (!isAdmin(user)) throw Errors.forbidden("เฉพาะผู้ดูแลระบบเท่านั้น");
  return user;
}

export const isDevLoginEnabled = () =>
  process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";

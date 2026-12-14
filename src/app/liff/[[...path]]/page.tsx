import { lineEnv } from "@/lib/line/config";
import { liffTargetFromPath } from "@/lib/liff-path";
import { LiffEntry } from "./LiffEntry";

export const metadata = { title: "เปิดใน LINE" };

export default async function LiffPage({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { path } = await params;
  return <LiffEntry liffId={lineEnv.liffId()} target={liffTargetFromPath(path, await searchParams)} />;
}

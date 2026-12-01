import type { SessionInput } from "@eye/shared";
import { findGame } from "../games/registry";
import { client, request } from "./api";
import { uuid } from "./recorder";
import { clearLegacySessions, loadLegacySessions, localDateOf, type LegacySession } from "./storage";

const BATCH = 200;

/** 旧记录里能导入的：游戏 ID 还认得，时间说得通 */
export function importableOf(all: LegacySession[], exists: (gameId: string) => boolean, now = Date.now()): LegacySession[] {
  return all.filter(
    (s) => exists(s.gameId) && Number.isFinite(s.at) && s.at > 0 && s.at <= now && Number.isFinite(s.seconds) && Number.isFinite(s.score),
  );
}

/** 指标里只留有限的数字，别的丢掉 */
function cleanMetrics(metrics: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(metrics)) {
    if (typeof value === "number" && Number.isFinite(value) && Object.keys(out).length < 40) out[key] = value;
  }
  return out;
}

/** 旧记录转成上报的格式：给每条配一个新的 id，日期按这台设备现在的时区算 */
export function toInputs(legacy: LegacySession[]): SessionInput[] {
  return legacy.map((s) => ({
    id: uuid(),
    gameId: s.gameId,
    endedAt: s.at,
    localDate: localDateOf(s.at),
    seconds: Math.min(3 * 3600, Math.max(0, Math.round(s.seconds))),
    score: Math.max(-1_000_000, Math.min(1_000_000, Math.round(s.score))),
    metrics: cleanMetrics(s.metrics),
    options: {},
    early: false,
    settingsSnapshot: null,
  }));
}

/** 这台设备上可以导入的旧记录 */
export function legacyImportable(): LegacySession[] {
  return importableOf(loadLegacySessions(), (id) => !!findGame(id));
}

/** "问过这个人没有"的标记，一个人只问一次 */
export const importAskedKey = (userId: string): string => `eye-exercise/import-asked/${userId}`;

/** 把本机的旧记录全部导入当前账号，返回导入了几条。成功后清掉本机的旧记录 */
export async function importLegacy(): Promise<number> {
  const inputs = toInputs(legacyImportable());
  for (let i = 0; i < inputs.length; i += BATCH) {
    await request(() => client.api.sessions.$post({ json: { sessions: inputs.slice(i, i + BATCH), imported: true } }));
  }
  clearLegacySessions();
  return inputs.length;
}

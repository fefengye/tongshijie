import type { ChangePasswordInput, GlassesPatch, GlassesSettings, LoginInput, MeResponse, ProfilePatch, RegisterInput, UserProfile } from "@eye/shared";
import { ApiError, client, perform, request, setUnauthorizedHandler, type Reply } from "./api";
import { flushOutbox, pendingCount } from "./recorder";
import { clearPlans, loadPlans } from "./plans";
import { clearStats, loadStats } from "./stats";
import { applyGlasses } from "./settings";

/** 当前登录的人。页面渲染前一定已经就绪（没登录就是 null） */
let current: MeResponse | null = null;
const listeners = new Set<() => void>();

export function me(): MeResponse | null {
  return current;
}

/** 状态没变就不通知：比如在登录页输错密码时服务器返回 401，这时本来就是未登录，重画一遍会把错误提示冲掉 */
export function setMe(next: MeResponse | null): void {
  if (current === next) return;
  current = next;
  for (const fn of listeners) fn();
}

/** 登录状态变化时调用。返回取消订阅的函数 */
export function onAuthChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// 任何一个接口返回 401，都说明登录态已经失效
setUnauthorizedHandler(() => setMe(null));

/** 启动时问服务器一次：已登录返回资料，没登录返回 null，连不上抛 NetworkError */
export async function boot(): Promise<MeResponse | null> {
  try {
    current = await request(() => client.api.me.$get());
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) current = null;
    else throw err;
  }
  return current;
}

/** 登录或注册成功后，服务器直接返回当前用户，记下来 */
async function signIn(send: () => Promise<Reply<MeResponse>>): Promise<MeResponse> {
  current = await request(send);
  return current;
}

export function login(input: LoginInput): Promise<MeResponse> {
  return signIn(() => client.api.auth.login.$post({ json: input }));
}

export function register(input: RegisterInput): Promise<MeResponse> {
  return signIn(() => client.api.auth.register.$post({ json: input }));
}

/** 注册页要知道当前是不是邀请码制 */
export function authOptions(): Promise<{ registration: "invite" | "open" }> {
  return request(() => client.api.auth.options.$get());
}

export async function logout(): Promise<void> {
  await perform(() => client.api.auth.logout.$post());
  clearStats();
  clearPlans();
  setMe(null);
}

/**
 * 登录之后（启动时发现已经登录也算）：把服务器上的东西同步到本机。
 * 眼镜设置覆盖本机的那份镜像；取一份汇总；再把没传上去的训练记录传上去。
 */
export async function afterSignIn(): Promise<void> {
  const m = me();
  if (!m) return;
  applyGlasses(m.settings);
  await Promise.all([loadStats(), loadPlans()]);
  const waiting = pendingCount(m.user.id);
  await flushOutbox(m.user.id);
  // 补传上去的记录不在刚才取的汇总里，重新取一次；今天在计划上的进度也可能因此变了
  if (pendingCount(m.user.id) < waiting) await Promise.all([loadStats(), loadPlans()]);
}

export function changePassword(input: ChangePasswordInput): Promise<void> {
  return perform(() => client.api.auth["change-password"].$post({ json: input }));
}

/** 退出其他设备，返回踢掉了几台 */
export function revokeOthers(): Promise<number> {
  return request(() => client.api.auth["revoke-others"].$post()).then((res) => res.revoked);
}

/** 只改传了的资料，返回更新后的账号 */
export function updateProfile(patch: ProfilePatch): Promise<UserProfile> {
  return request(() => client.api.me.$patch({ json: patch })).then(async (res) => {
    if (current) current = { ...current, user: res.user };
    return res.user;
  });
}

/** 只改传了的眼镜设置，返回更新后的设置 */
export function updateGlasses(patch: GlassesPatch): Promise<GlassesSettings> {
  return request(() => client.api.settings.$patch({ json: patch })).then((res) => {
    if (current) current = { ...current, settings: res.settings };
    return res.settings;
  });
}

import { createRouter, createWebHashHistory, type RouteLocationNormalizedLoaded, type RouteRecordRaw } from "vue-router";
import type { Component } from "vue";
import { toast } from "vue-sonner";
import { me, onAuthChange } from "@/core/auth";
import { entryRedirect } from "@/core/router";
import { legacyPages } from "./legacyPages";

declare module "vue-router" {
  interface RouteMeta {
    /** 还没迁到 Vue 的页面：地址一变（包括查询参数）就要整页重画 */
    redraw?: boolean;
  }
}

function legacy(path: string, page: Component): RouteRecordRaw {
  return { path, component: page, meta: { redraw: true } };
}

/** 迁到 Vue 的页面按页面拆成单独的文件，进到那一页才去取。路由会等它取回来再换页 */
function page(path: string, load: () => Promise<Component>): RouteRecordRaw {
  return { path, component: load };
}

const routes: RouteRecordRaw[] = [
  legacy("/", legacyPages.root),
  legacy("/home", legacyPages.home),
  legacy("/login", legacyPages.login),
  legacy("/register", legacyPages.register),
  page("/account/:tab?", () => import("@/pages/account/AccountPage.vue")),
  page("/plan", () => import("@/pages/plan/PlanPage.vue")),
  legacy("/play/:id", legacyPages.game),
  page("/records", () => import("@/pages/records/RecordsPage.vue")),
  page("/guide", () => import("@/pages/guide/GuidePage.vue")),
  // 认不出的地址回大厅
  { path: "/:pathMatch(.*)*", redirect: "/" },
];

/** 地址还是 # 开头（#/account/device），旧书签和链接都不变 */
export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  // 换一页就从顶部开始看
  scrollBehavior: () => ({ top: 0 }),
});

function plainQuery(route: RouteLocationNormalizedLoaded): Record<string, string | undefined> {
  const query: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(route.query)) query[k] = Array.isArray(v) ? (v[0] ?? undefined) : (v ?? undefined);
  return query;
}

// 没登录的一律先去登录，登录后回到原来要去的页面；已登录的访问登录页则直接回大厅或 next 指定的页面。
// 规则本身在 core/router 的 entryRedirect 里，那里有单元测试
router.beforeEach((to) => entryRedirect(to.path, plainQuery(to), !!me()) ?? true);

// 登录失效时重新走一遍当前地址，守卫会把人带去登录页。登录成功由页面自己跳转，不在这里处理
onAuthChange(() => {
  if (me()) return;
  const current = router.currentRoute.value;
  const target = entryRedirect(current.path, plainQuery(current), false);
  if (target) void router.replace(target);
});

// 某一页的代码没取到（断网，或者服务器更新过、旧页面还在开着）：不换页，告诉用户刷新。
// 其它的错误不在这里处理
router.onError((err) => {
  if (/dynamically imported module|Loading chunk|module script failed/i.test(String(err?.message))) toast.error("页面没加载出来，请刷新后重试");
});

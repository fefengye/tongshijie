import { createRouter, createWebHashHistory, type RouteLocationNormalizedLoaded, type RouteRecordRaw } from "vue-router";
import type { Component } from "vue";
import { me, onAuthChange } from "@/core/auth";
import { entryRedirect } from "@/core/router";
import AccountPage from "@/pages/account/AccountPage.vue";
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

const routes: RouteRecordRaw[] = [
  legacy("/", legacyPages.root),
  legacy("/home", legacyPages.home),
  legacy("/login", legacyPages.login),
  legacy("/register", legacyPages.register),
  { path: "/account/:tab?", component: AccountPage },
  legacy("/plan", legacyPages.plan),
  legacy("/play/:id", legacyPages.game),
  legacy("/records", legacyPages.records),
  legacy("/guide", legacyPages.guide),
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

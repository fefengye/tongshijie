import { defineComponent, h, type Component } from "vue";
import { useRoute, type RouteLocationNormalizedLoaded } from "vue-router";
import { me } from "@/core/auth";
import { accountTab } from "@/core/router";
import { renderLogin, renderRegister } from "@/ui/authPages";
import { renderAccount } from "@/ui/accountPage";
import { renderGame } from "@/ui/gamePage";
import { renderGuide } from "@/ui/guidePage";
import { renderHome } from "@/ui/homePage";
import { renderHub } from "@/ui/hub";
import { renderPlanPage } from "@/ui/planPage";
import { renderRecords } from "@/ui/recordsPage";
import LegacyPage from "./LegacyPage.vue";

type Draw = (host: HTMLElement, stale: () => boolean, route: RouteLocationNormalizedLoaded) => unknown;

/** 把一个还没迁成 Vue 的旧页面（ui/*.ts 里的 renderX）包成路由组件，原样挂进外壳 */
function legacyPage(draw: Draw): Component {
  return defineComponent({
    name: "LegacyRoutePage",
    setup() {
      const route = useRoute();
      return () => h(LegacyPage, { draw: (host: HTMLElement, stale: () => boolean) => draw(host, stale, route) });
    },
  });
}

/** 路由上的查询参数转成旧页面用的 URLSearchParams（同名多值时取第一个） */
function queryOf(route: RouteLocationNormalizedLoaded): URLSearchParams {
  return new URLSearchParams(Object.entries(route.query).map(([k, v]) => [k, first(v)]));
}

/** 路由参数和查询参数可能是数组（同名出现多次），值也可能是空；取第一个，没有就当空字符串 */
function first(value: unknown): string {
  const one = Array.isArray(value) ? value[0] : value;
  return typeof one === "string" ? one : "";
}

/** 还没迁成 Vue 的页面。每迁走一个，就把这里换成真正的页面组件 */
export const legacyPages = {
  // 根地址：已经登录的直接进大厅，没登录的看到首页
  root: legacyPage((host, stale) => (me() ? renderHub(host) : renderHome(host, stale))),
  home: legacyPage((host, stale) => renderHome(host, stale)),
  login: legacyPage((host, _stale, route) => renderLogin(host, queryOf(route))),
  register: legacyPage((host, stale, route) => renderRegister(host, queryOf(route), stale)),
  account: legacyPage((host, _stale, route) => renderAccount(host, accountTab(first(route.params.tab)))),
  plan: legacyPage((host, stale) => renderPlanPage(host, stale)),
  game: legacyPage((host, _stale, route) => renderGame(host, String(route.params.id), queryOf(route))),
  records: legacyPage((host, stale) => renderRecords(host, stale)),
  guide: legacyPage((host) => renderGuide(host)),
} as const;

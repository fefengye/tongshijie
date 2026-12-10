import "./styles.css";
import { createApp } from "vue";
import App from "./app/App.vue";
import { router } from "./app/router";
import { afterSignIn, boot, me } from "./core/auth";
import { flushOutbox } from "./core/recorder";
import OfflinePage from "./pages/OfflinePage.vue";

const root: HTMLElement = document.getElementById("app") ?? (() => {
  throw new Error("找不到 #app");
})();

/** 启动：先问服务器登录状态并同步数据，再把页面挂上去。连不上就显示重试页 */
async function start(): Promise<void> {
  try {
    await boot();
    await afterSignIn();
  } catch {
    // 连不上服务器：显示重试页，而不是把人带去登录页。它不走路由，单独挂一个小的应用；
    // 点「重试」先把它卸掉，再从头走一遍启动
    const offline = createApp(OfflinePage, {
      retry: () => {
        offline.unmount();
        void start();
      },
    });
    offline.mount(root);
    return;
  }
  const app = createApp(App).use(router);
  await router.isReady();
  app.mount(root);
}

// 断网时留在本机的训练记录，联网后补传
window.addEventListener("online", () => {
  const userId = me()?.user.id;
  if (userId) void flushOutbox(userId);
});

void start();

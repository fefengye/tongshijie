import "./styles.css";
import { afterSignIn, boot, me, onAuthChange } from "./core/auth";
import { flushOutbox } from "./core/recorder";
import { accountTab, loginRedirect, navigate, onRoute, parseHash, type Route } from "./core/router";
import { renderLogin, renderRegister, safeNext } from "./ui/authPages";
import { renderAccount } from "./ui/accountPage";
import { renderGame } from "./ui/gamePage";
import { renderGuide } from "./ui/guidePage";
import { renderHome } from "./ui/homePage";
import { renderHub } from "./ui/hub";
import { renderOffline } from "./ui/offline";
import { renderPlanPage } from "./ui/planPage";
import { renderRecords } from "./ui/recordsPage";

const app: HTMLElement = document.getElementById("app") ?? (() => {
  throw new Error("找不到 #app");
})();

let cleanup: (() => void) | null = null;
let mountId = 0;

/**
 * 换一页：先清掉上一页，再渲染新的。
 * stale() 告诉异步的页面"用户已经去了别处"，避免把迟到的内容画到别的页面上。
 */
function mount(render: (root: HTMLElement, stale: () => boolean) => (() => void) | void): void {
  cleanup?.();
  cleanup = null;
  app.replaceChildren();
  const id = ++mountId;
  cleanup = render(app, () => id !== mountId) ?? null;
  window.scrollTo(0, 0);
}

function route(r: Route): void {
  const [head, id] = r.segments;
  // 没登录的一律先去登录，登录后回到原来要去的页面；已登录的访问登录页则直接回大厅或指定页面
  if (!me()) {
    const to = loginRedirect(r);
    if (to) return navigate(to);
  }
  if (me() && (head === "login" || head === "register")) return navigate(safeNext(r.query.get("next")));

  // 根地址：已经登录的直接进大厅，没登录的看到首页。首页自己也有地址，登录了也能回来看
  if (head === "home" || (r.path === "/" && !me())) return mount((root, stale) => renderHome(root, stale));

  if (head === "login") return mount((root) => renderLogin(root, r.query));
  if (head === "register") return mount((root, stale) => void renderRegister(root, r.query, stale));
  if (head === "account") {
    // 大厅的「先去准备」以前链到 #/account?go=device，这样的旧链接继续直达本机设置
    if (r.query.get("go") === "device") return navigate("#/account/device");
    return mount((root) => renderAccount(root, accountTab(id)));
  }
  if (head === "plan") return mount((root, stale) => renderPlanPage(root, stale));
  if (head === "play" && id) return mount((root) => renderGame(root, id, r.query));
  if (head === "records") return mount((root, stale) => renderRecords(root, stale));
  if (head === "guide") return mount(renderGuide);
  // 设置已经并入「我的」。旧书签和链接直达那里的本机设置
  if (head === "settings") return navigate("#/account/device");
  return mount(renderHub);
}

async function start(): Promise<void> {
  try {
    await boot();
    await afterSignIn();
  } catch {
    // 连不上服务器：显示重试页，而不是把人带到登录页
    renderOffline(app, () => void start());
    return;
  }
  onRoute(route);
}

// 登录失效时重新走一遍当前路由，守卫会把人带去登录页。登录成功由页面自己跳转，不在这里处理
onAuthChange(() => {
  if (!me()) route(parseHash(location.hash));
});

// 断网时留在本机的训练记录，联网后补传
window.addEventListener("online", () => {
  const userId = me()?.user.id;
  if (userId) void flushOutbox(userId);
});

void start();

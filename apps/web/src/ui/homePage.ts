import { authOptions, me } from "../core/auth";
import { loadSettings } from "../core/settings";
import { GAMES } from "../games/registry";
import { CATEGORIES, CATEGORY_NAMES } from "../games/types";
import { GUIDE_FAQ } from "../pages/guide/content";
import { h, type Child } from "./dom";
import { card, heroDemo } from "./hub";
import { brandLink, DISCLAIMER, footer } from "./layout";
import { mascot } from "./mascot";

/** 把一组问答排成可以点开的折叠块 */
function faqList(items: ReadonlyArray<readonly [string, string]>): HTMLElement {
  return h("div", { class: "faq" }, ...items.map(([q, a]) => h("details", null, h("summary", null, q), h("p", null, a))));
}

/** 第一次来的人会问的六条。使用指南里已有的五条跟在后面 */
const FIRST_FAQ: ReadonlyArray<readonly [string, string]> = [
  ["这是什么？能代替医院里的训练吗？", "这是一个在家做双眼视功能训练的辅助工具。它用红蓝眼镜把画面分开交给两只眼，训练同时视、双眼融合和立体视，和视光门诊里的训练原理相近，但不能替代门诊的训练和检查。"],
  ["孩子能自己练吗？", "练习者要能看懂规则、如实作答，所以年纪小的孩子需要家长在旁边陪着。第一次用，请家长先把这一页和使用指南看一遍。"],
  ["需要处方吗？我适不适合？", "不需要处方。如果你正在接受眼科治疗，或者不确定自己适不适合，请先问眼科或视光医师。"],
  ["每天要练多久？", "每天 1 次，10–15 分钟。宁少勿多，累了就停。"],
  ["手机可以用吗？", "建议用电脑或平板。屏幕大一些，训练画面才摆得开。"],
  ["训练记录存在哪里？换一台设备还在吗？", "每场结束后，记录先存在这台设备上，再上传到你的账号。换设备后登录同一个账号，记录还在。距离和屏幕校准属于本机设置，换设备要重做一遍。"],
];

/** 「需要准备什么」下面的小图标，蓝色线描。文件在 apps/web/public/icons/ 下，只是装饰 */
const needIcon = (file: string) =>
  h("img", { class: "home-need-icon", src: `${import.meta.env.BASE_URL}icons/${file}`, width: 48, height: 48, alt: "", "aria-hidden": "true" });

/** 首页的顶栏：站标、三个页内跳转、登录和注册（已经登录的只有一个「进入大厅」）。
 *  页内跳转带着 anchor 类：窄屏的顶栏放不下它们，样式里会收起来 */
function homeHeader(signedIn: boolean, jump: (id: string) => (e: Event) => void, register: HTMLElement): HTMLElement {
  const nav: Child[] = [
    h("a", { class: "nav-link anchor", href: "#/home", onclick: jump("home-how") }, "怎么练"),
    h("a", { class: "nav-link anchor", href: "#/home", onclick: jump("home-games") }, "训练游戏"),
    h("a", { class: "nav-link anchor", href: "#/home", onclick: jump("home-faq") }, "常见问题"),
  ];
  if (signedIn) nav.push(h("a", { class: "btn primary small", href: "#/" }, "进入大厅"));
  else nav.push(h("a", { class: "nav-link", href: "#/login" }, "登录"), register);
  return h("header", { class: "topbar" }, h("div", { class: "topbar-inner" }, brandLink(signedIn ? "#/" : "#/home"), h("nav", { class: "nav" }, ...nav)));
}

/** 一块内容：小标题、大标题，然后是正文 */
function section(id: string, eyebrow: string, title: string, ...body: Child[]): HTMLElement {
  return h("section", { class: "home-section", id }, h("p", { class: "eyebrow" }, eyebrow), h("h2", null, title), ...body);
}

/**
 * 首页：不用登录就能看的介绍页。没登录的人访问根地址看到的就是它；
 * 已经登录的人直接进大厅，想回来看可以从大厅页脚的「关于本站」进来。
 */
export function renderHome(root: HTMLElement, stale: () => boolean): () => void {
  const signedIn = !!me();
  const demo = heroDemo(loadSettings());
  // 哈希已经被路由占用，页内跳转不能写成 #id，只能自己滚过去
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const jump = (id: string) => (e: Event) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  };

  // 注册按钮的文字跟着服务端的注册模式走，还没取到之前按开放注册显示
  const registerButtons: HTMLAnchorElement[] = [];
  const navRegister = h("a", { class: "btn primary small", href: "#/register" }, "注册");
  const actions = () => {
    if (signedIn) return h("div", { class: "home-actions" }, h("a", { class: "btn primary lg", href: "#/" }, "进入大厅"));
    const primary = h("a", { class: "btn primary lg", href: "#/register" }, "注册并开始训练");
    registerButtons.push(primary);
    return h("div", { class: "home-actions" }, primary, h("a", { class: "btn lg", href: "#/login" }, "已有账号，去登录 →"));
  };
  void authOptions()
    .then((o) => {
      if (stale()) return;
      const invite = o.registration === "invite";
      navRegister.textContent = invite ? "邀请码注册" : "注册";
      for (const b of registerButtons) b.textContent = invite ? "用邀请码注册并开始训练" : "注册并开始训练";
    })
    .catch(() => {
      // 取不到注册模式时，按钮就按默认的文字显示
    });

  const gameCount = GAMES.length;
  const facts: ReadonlyArray<readonly [string, string]> = [
    ["每天 1 次", "每次 10–15 分钟，累了就停"],
    [`${gameCount} 个游戏`, "同时视、双眼融合、立体视"],
    ["电脑或平板", "加一副红蓝眼镜"],
  ];

  const hero = h(
    "section",
    { class: "home-hero" },
    h(
      "div",
      null,
      h("p", { class: "eyebrow" }, "三级视功能 · 在家自助训练"),
      h("h1", null, "两只眼睛，", h("br"), "一起看清楚。"),
      h("p", { class: "lede" }, "戴上一副红蓝眼镜，画面会分别交给两只眼睛。每天十几分钟，从同时视、双眼融合练到立体视。"),
      actions(),
    ),
    h(
      "aside",
      { class: "today" },
      h("div", { class: "home-demo-head" }, mascot(160, "mascot-hero")),
      h("div", { class: "today-demo" }, demo.canvas, h("p", { class: "demo-cap" }, "戴上眼镜看：老虎会在笼子里外移动")),
    ),
  );

  const why = section(
    "home-why",
    "为什么做成游戏",
    "训练难在每天坚持，游戏让坚持容易一点。",
    h(
      "div",
      { class: "home-two" },
      h("p", null, "双眼视功能训练的动作不复杂，难的是每天都要做，还要做对。这里把训练做成一个个一分多钟到三分多钟的小游戏，每场都有得分和难度变化。做没做、做得怎么样，一眼就能看到。"),
      h("p", null, "游戏里的画面是分开交给两只眼睛的。任何一只眼单独看，画面都不完整：线是断的，老虎不在笼子里，球看不出深浅。只有两只眼一起配合，游戏才玩得下去。"),
    ),
  );

  // 「怎么练」的三步。游戏的个数跟着实际的游戏数走，不另写一个数字
  const steps: ReadonlyArray<readonly [string, string]> = [
    ["花十分钟准备好", "戴上红蓝眼镜，量好坐的距离，再到设置里完成三项准备：确认哪只眼看红色、量距离、用尺子校准屏幕。以后换了屏幕或眼镜，再改一次就行。"],
    ["挑一个游戏，或者定一份计划", `可以从 ${gameCount} 个游戏里随便挑一个开始。也可以先定一份计划，把每天要练的游戏和顺序排好，之后照着做。`],
    ["每天 10–15 分钟，练完自动记录", `先用${CATEGORY_NAMES.simultaneous}热身，再练${CATEGORY_NAMES.fusion}，最后用${CATEGORY_NAMES.stereo}收尾。每场的得分、用时和数值都会记下来，攒成走势，和过去的自己比。`],
  ];
  const how = section(
    "home-how",
    "怎么练",
    "先花十分钟准备好，之后每天练一次。",
    h(
      "ol",
      { class: "home-steps" },
      ...steps.map(([title, text], i) => h("li", null, h("b", { class: "num" }, `0${i + 1}`), h("h3", null, title), h("p", null, text))),
    ),
  );

  // 没登录的人点了卡片，路由会先带去登录，登录后回到这个游戏，所以两种情况都直接链到游戏
  const groups = CATEGORIES.map((c) =>
    h(
      "section",
      { class: "category" },
      h("header", { class: "cat-head" }, h("h2", null, c.name), h("p", null, c.line)),
      h("div", { class: "grid" }, ...GAMES.filter((g) => g.category === c.id).map((g, n) => card(g, n === 0, { href: `#/play/${g.id}`, go: signedIn ? "开始 →" : "登录后开始 →", plain: true }))),
    ),
  );
  const games = section(
    "home-games",
    "训练游戏",
    `${gameCount} 个游戏，从${CATEGORY_NAMES.simultaneous}练到${CATEGORY_NAMES.stereo}。`,
    h("p", { class: "page-lede" }, "红蓝眼镜把画面分开交给两只眼，一只看红色，另一只看青色。卡片的预览图是游戏的真实画面，戴上眼镜就能看出效果。"),
    ...groups,
  );

  const needs = section(
    "home-needs",
    "开始之前",
    "两样东西就够了。",
    h(
      "div",
      { class: "home-needs" },
      h(
        "div",
        { class: "home-need" },
        needIcon("need-screen.svg"),
        h("h3", null, "一台电脑或平板"),
        h("p", null, "放在桌上，屏幕正对你，不要斜着看。坐好后离屏幕 40–60 厘米，每次都一样，因为距离变了，同样的画面对应的训练量也会变。房间要安静、光线偏暗，屏幕亮度调到舒服、不刺眼。"),
      ),
      h(
        "div",
        { class: "home-need" },
        needIcon("need-glasses.svg"),
        h("h3", null, "一副红蓝眼镜"),
        h("p", null, "两片颜色不同就行，红蓝或红绿都可以，网上很容易买到。左右戴反了也没关系，在设置里选对位置就可以。"),
      ),
    ),
  );

  const faq = section("home-faq", "常见问题", "第一次来，先看这几条。", h("div", { class: "home-faq" }, faqList([...FIRST_FAQ, ...GUIDE_FAQ])));

  const cta = h(
    "section",
    { class: "home-cta" },
    h(
      "div",
      null,
      h("h2", null, "今天就开始，", h("br"), "让两只眼睛一起看清楚。"),
      actions(),
      h("p", { class: "home-fine" }, DISCLAIMER),
    ),
    mascot(224, "mascot-home-cta", "mascot-cheer-sticker.svg"),
  );

  root.append(
    homeHeader(signedIn, jump, navRegister),
    h("div", { class: "page home" }, hero, h("div", { class: "home-facts" }, ...facts.map(([title, note]) => h("div", null, h("b", null, title), h("span", null, note)))), why, how, games, needs, faq, cta, footer()),
  );
  document.title = "眼睛练习 · 在家做的三级视功能训练";
  return demo.stop;
}

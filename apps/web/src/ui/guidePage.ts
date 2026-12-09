import { h, type Child } from "./dom";
import { footer, header } from "./layout";

const link = (href: string, label: string) => h("a", { href }, label);

/** 常见问题。首页也用这五条，改了两边都会变 */
export const GUIDE_FAQ: ReadonlyArray<readonly [string, string]> = [
  ["只看得到一种颜色", "眼镜没戴好，或者设置里「红色镜片戴在哪只眼前」选反了。也可能是屏幕太亮、另一种颜色被冲淡，压暗一点再试。"],
  ["某个游戏始终做不了", "退一档：先练同一类里更简单的，或者缩短时长。立体视显示「未测出」时，先练一两周同时视和融合再来。"],
  ["头晕、头痛、恶心", "立刻停止并休息，下次减量。反复出现就暂停训练，去就诊。"],
  ["数值和医院测的不一样", "这里的棱镜度和立体视锐都是估算值，依赖屏幕和距离，只用来自我比较，不能当检查结果。"],
  ["有光敏性癫痫史", "随机点画面不适合，使用前请先咨询医生。"],
];

/** 把一组问答排成可以点开的折叠块 */
export function faqList(items: ReadonlyArray<readonly [string, string]>): HTMLElement {
  return h("div", { class: "faq" }, ...items.map(([q, a]) => h("details", null, h("summary", null, q), h("p", null, a))));
}

function block(title: string, ...body: Child[]): HTMLElement {
  return h("section", null, h("h2", null, title), ...body);
}

export function renderGuide(root: HTMLElement): void {
  root.append(
    header("guide"),
    h(
      "div",
      { class: "page narrow guide" },
      h("h1", { class: "page-title" }, "使用指南"),
      h("p", { class: "page-lede" }, "十分钟的准备，决定训练有没有效果。先看完这一页再开始。"),
      block(
        "开始之前",
        h("ul", null, h("li", null, "一副红蓝眼镜（红绿也行）。两片颜色不同即可，左右戴反了在设置里对应上就可以。"),
          h("li", null, "安静、光线偏暗的房间。屏幕正对你，不要斜着看；亮度调到舒服、不刺眼。"),
          h("li", null, "距离固定在 40–60 厘米，每次一样。距离变了，同样的画面对应的训练量也会变。"),
          h("li", null, "第一次用，先到", link("#/account/glasses", "设置"), "完成三项准备：确认哪只眼看红色、量距离、用尺子校准屏幕。")),
      ),
      block(
        "每次怎么练",
        h("ol", null,
          h("li", null, "每天 1 次，10–15 分钟。宁少勿多，疲劳就停。"),
          h("li", null, "顺序：先用同时视热身，再练双眼融合，最后用立体视收尾。大厅里的「外隐斜日常流程」就是按这个排的。"),
          h("li", null, "在「清晰、单一」的范围内练。出现重影或持续模糊就退回来，不要眯眼、歪头或硬撑。"),
          h("li", null, "两种颜色都要一直看得见。哪种颜色时有时无，说明那只眼此刻被抑制了：放松，或者到设置里把偏暗的一边调亮。"),
          h("li", null, "每个游戏 3–5 分钟就够，中间看看远处休息一下。")),
      ),
      h(
        "section",
        { class: "callout" },
        h("h2", null, "外隐斜的训练重点"),
        h("p", null, "外隐斜是双眼在放松时偏向外侧，要靠额外的向内集合才能看成一个。训练的目标是让「轻松集合」的范围更大、更持久，而不是直接改变眼位。"),
        h("ul", null,
          h("li", null, "优先练：集合保持、手动集合、拉近推远。重点看三个数——集合保持的峰值、清晰单视范围里集合一侧的数值、能连续保持的时间。"),
          h("li", null, "散开方向（散开保持、手动散开）以「维持」为目标。练到不舒服就停，不要追求更大的量。"),
          h("li", null, "同时视和立体视游戏可以加「集合负荷」：在向内集合的状态下完成，更接近日常用眼。"),
          h("li", null, "通常要坚持数周到数月才会感到变化。建议先在视光门诊做一次双眼视功能检查（眼位、融像范围、调节功能），带着结果练更有数，复查时也有对照。")),
      ),
      block(
        "常见问题",
        faqList(GUIDE_FAQ),
      ),
      h(
        "section",
        { class: "callout warn" },
        h("h2", null, "免责声明"),
        h("p", null, "本站是视觉训练的辅助工具，不构成医疗建议，也不能替代眼科或视光医师的诊断和治疗。训练中出现持续复视、头痛或恶心，请停练并就诊。"),
      ),
      footer(),
    ),
  );
  document.title = "使用指南 · 眼睛练习";
}

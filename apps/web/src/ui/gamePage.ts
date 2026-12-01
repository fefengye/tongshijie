import { currentPlan } from "../core/plans";
import { navigate } from "../core/router";
import { loadSettings } from "../core/settings";
import { GAME_NAMES, findGame } from "../games/registry";
import { GameShell } from "../games/shell";

export function renderGame(root: HTMLElement, id: string, query: URLSearchParams): () => void {
  const def = findGame(id);
  if (!def) {
    navigate("#/");
    return () => {};
  }
  // 只有地址里的计划确实是进行中的计划、步骤号也对得上时，才认为是在计划里
  const plan = currentPlan()?.plan;
  const step = Number(query.get("step") ?? 0);
  const inPlan =
    plan && query.get("plan") === plan.id && Number.isInteger(step) && plan.steps[step]?.gameId === id
      ? { id: plan.id, title: plan.name, steps: plan.steps.map((s) => s.gameId), index: step, load: plan.steps[step].load }
      : null;
  const shell = new GameShell(def, root, loadSettings(), {
    plan: inPlan,
    planNames: GAME_NAMES,
    onExit: (to) => navigate(to ?? "#/"),
  });
  // 开发模式下把外壳挂到 window 上，方便在浏览器控制台里手动推进帧、调试游戏流程
  if (import.meta.env.DEV) (window as unknown as { __eyeShell?: GameShell }).__eyeShell = shell;
  document.title = `${def.name} · 眼睛练习`;
  return () => {
    if (import.meta.env.DEV) delete (window as unknown as { __eyeShell?: GameShell }).__eyeShell;
    shell.destroy();
  };
}

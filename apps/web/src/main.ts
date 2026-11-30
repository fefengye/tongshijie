import "./styles.css";
import { onRoute, type Route } from "./core/router";
import { renderGame } from "./ui/gamePage";
import { renderGuide } from "./ui/guidePage";
import { renderHub } from "./ui/hub";
import { renderRecords } from "./ui/recordsPage";
import { renderSettings } from "./ui/settingsPage";

const app: HTMLElement = document.getElementById("app") ?? (() => {
  throw new Error("找不到 #app");
})();

let cleanup: (() => void) | null = null;

function mount(render: (root: HTMLElement) => (() => void) | void): void {
  cleanup?.();
  cleanup = null;
  app.replaceChildren();
  cleanup = render(app) ?? null;
  window.scrollTo(0, 0);
}

function route(r: Route): void {
  const [head, id] = r.segments;
  if (head === "play" && id) return mount((root) => renderGame(root, id, r.query));
  if (head === "settings") return mount(renderSettings);
  if (head === "records") return mount(renderRecords);
  if (head === "guide") return mount(renderGuide);
  return mount(renderHub);
}

onRoute(route);

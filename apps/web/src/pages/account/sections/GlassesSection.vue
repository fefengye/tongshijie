<script setup lang="ts">
import type { GlassesPatch } from "@eye/shared";
import type { AcceptableValue } from "reka-ui";
import { onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { messageOf } from "@/core/api";
import { updateGlasses } from "@/core/auth";
import { createSaveQueue } from "@/core/saveQueue";
import { FILTER_LABELS, loadSettings, saveGlassesLocally, type FilterKind } from "@/core/settings";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import SettingRow from "@/components/SettingRow.vue";
import { cn } from "@/lib/utils";
import { makeAnaglyph } from "@/ui/layout";
import { drawGlassesCheck } from "../glassesCheck";
import { FILTERS, percent, useNumber } from "../settings";

// 这三项跟着账号走：改了先写进本机的镜像（游戏渲染时同步读它），再把完整的三项传给服务器。
// 传是排队的（见 core/saveQueue）：按钮点了马上传，滑块等手停下来再传
const s = reactive(loadSettings());
const status = ref<{ failed: boolean; text: string } | null>(null);
const queue = createSaveQueue(
  async () => {
    await updateGlasses({ redEye: s.redEye, filter: s.filter, level: { ...s.level } });
  },
  {
    saved: () => {
      status.value = { failed: false, text: "已保存到账号" };
    },
    failed: (err) => {
      status.value = { failed: true, text: `没保存到账号（${messageOf(err)}）。这台设备上已经生效，下次修改时会再试。` };
    },
  },
);

function change(patch: GlassesPatch, when: "now" | "soon"): void {
  Object.assign(s, saveGlassesLocally(patch));
  status.value = { failed: false, text: "正在保存到账号…" };
  if (when === "now") queue.push();
  else queue.pushSoon();
}

/** 按钮组发来的值：单选时是一个字符串，点已选中的那一项时是空的 */
function pickRedEye(value: AcceptableValue | AcceptableValue[]): void {
  if (value === "left" || value === "right") change({ redEye: value }, "now");
}

function pickFilter(value: AcceptableValue | AcceptableValue[]): void {
  if (typeof value === "string" && value in FILTER_LABELS) change({ filter: value as FilterKind }, "now");
}

const left = useNumber(() => s.level.left, (v) => change({ level: { ...s.level, left: v } }, "soon"));
const right = useNumber(() => s.level.right, (v) => change({ level: { ...s.level, right: v } }, "soon"));

// ---- 自检图：红蓝两个词分别只给一只眼看。镜片位置、类型、亮度一变就重画 ----
const host = ref<HTMLElement>();
let frame = 0;
function redraw(): void {
  if (!host.value) return;
  const eyes = makeAnaglyph("check-canvas", 480, 210, s);
  eyes.canvas.className = "block h-auto w-full";
  drawGlassesCheck(eyes);
  host.value.replaceChildren(eyes.canvas);
}
// 拖滑块时改动很密，合到下一帧画一次
function scheduleRedraw(): void {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(redraw);
}
onMounted(redraw);
watch(() => [s.redEye, s.filter, s.level.left, s.level.right], scheduleRedraw);
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  queue.cancel();
});
</script>

<template>
  <SettingRow title="红色镜片戴在哪只眼前？" description="眼镜不同，红色镜片的位置也不同。拿不准就看下面的自检图。">
    <ToggleGroup :model-value="s.redEye" type="single" variant="outline" aria-label="红色镜片戴在哪只眼前" @update:model-value="pickRedEye">
      <ToggleGroupItem value="left">左眼看红色</ToggleGroupItem>
      <ToggleGroupItem value="right">右眼看红色</ToggleGroupItem>
    </ToggleGroup>
  </SettingRow>
  <Separator />
  <SettingRow title="眼镜类型" description="两片镜片各是什么颜色。">
    <ToggleGroup :model-value="s.filter" type="single" variant="outline" aria-label="眼镜类型" @update:model-value="pickFilter">
      <ToggleGroupItem v-for="f in FILTERS" :key="f.value" :value="f.value">{{ f.label }}</ToggleGroupItem>
    </ToggleGroup>
  </SettingRow>
  <Separator />
  <SettingRow title="左眼画面亮度">
    <Slider v-model="left" :min="0.35" :max="1" :step="0.05" aria-label="左眼画面亮度" class="max-w-sm" />
    <span class="w-12 text-right tabular-nums">{{ percent(s.level.left) }}</span>
  </SettingRow>
  <Separator />
  <SettingRow title="右眼画面亮度">
    <Slider v-model="right" :min="0.35" :max="1" :step="0.05" aria-label="右眼画面亮度" class="max-w-sm" />
    <span class="w-12 text-right tabular-nums">{{ percent(s.level.right) }}</span>
  </SettingRow>
  <Separator />
  <SettingRow title="自检图" wide description="戴上眼镜，闭上左眼，应该只看得到「右眼」和一个星形；闭上右眼，只看得到「左眼」和一个圆环。如果正好相反，把上面第一项换过来。哪个画面明显偏暗，就把那一边的亮度调高。">
    <div ref="host" class="w-full max-w-lg overflow-hidden rounded-2xl bg-black leading-none" />
  </SettingRow>
  <Separator />
  <p class="px-6 py-4" :class="cn(status?.failed ? 'text-destructive' : 'text-muted-foreground')" role="status">{{ status?.text ?? "改了会立即保存到账号，训练时按这里的设置分眼。" }}</p>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { toast } from "vue-sonner";
import { DEFAULT_PX_PER_CM } from "@/core/optics";
import { navigate } from "@/core/router";
import { geometryOf, loadSettings, resetDeviceSettings, saveDeviceLocally, type DevicePatch } from "@/core/settings";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import SettingRow from "@/components/SettingRow.vue";
import { derivedText, useNumber } from "../settings";

// 这几项只跟这台设备有关，不跟账号走：改了就写进本机存储
const s = reactive(loadSettings());
/** 只写改的这一项。眼镜那三项以存储里的为准（可能刚在「眼镜校准」里改过），不能拿这里的一份旧值盖回去 */
function save(patch: DevicePatch): void {
  Object.assign(s, saveDeviceLocally(patch));
}

const distance = useNumber(() => s.distanceCm, (v) => save({ distanceCm: v }));
const ppc = useNumber(() => s.pxPerCm, (v) => save({ pxPerCm: v }));
const geometry = computed(() => geometryOf(s));
// 屏幕上比着尺子调的那条线：两端相距 10 厘米
const rulerWidth = computed(() => `${s.pxPerCm * 10}px`);

function finish(): void {
  save({ ready: true });
  navigate("/");
}

const resetting = ref(false);
function reset(): void {
  resetDeviceSettings();
  Object.assign(s, loadSettings());
  toast.success("本机设置已恢复默认值");
}
</script>

<template>
  <p class="text-muted-foreground px-6 py-5">观看距离和屏幕尺寸跟这台设备有关，只保存在本机，不跟账号走。换一台电脑或平板要重新调。</p>
  <Separator />

  <SettingRow title="眼睛到屏幕的距离" description="用尺子量一下，以后每次都在差不多的位置练。距离变了，同样的画面对应的棱镜度也会变。">
    <Slider v-model="distance" :min="30" :max="100" :step="1" aria-label="眼睛到屏幕的距离" class="max-w-sm" />
    <span class="w-16 text-right tabular-nums">{{ Math.round(s.distanceCm) }} cm</span>
  </SettingRow>
  <Separator />
  <SettingRow title="屏幕尺寸" wide description="把一把尺子横着贴在屏幕上，拖动滑块，让这条线的两端正好相距 10 厘米。">
    <div class="flex w-full flex-col gap-4">
      <div class="overflow-x-auto py-4">
        <div class="border-foreground relative h-8 border-x-2" :style="{ width: rulerWidth }">
          <span class="border-input absolute inset-x-0 top-1/2 border-t" aria-hidden="true" />
          <span class="text-muted-foreground bg-background absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-2 tabular-nums whitespace-nowrap">10 cm</span>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <Slider v-model="ppc" :min="20" :max="120" :step="0.1" aria-label="每厘米的像素数" class="max-w-sm" />
        <span class="w-32 text-right whitespace-nowrap tabular-nums">{{ s.pxPerCm.toFixed(1) }} 像素/厘米</span>
        <Button variant="outline" size="sm" @click="save({ pxPerCm: DEFAULT_PX_PER_CM })">恢复估算值</Button>
      </div>
      <p class="text-muted-foreground tabular-nums">{{ derivedText(geometry, s.distanceCm) }}</p>
    </div>
  </SettingRow>
  <Separator />
  <SettingRow title="训练时的声音" description="答题的短音效和加油的语音。训练画面右上角的音符按钮就是这一个开关。">
    <Switch :model-value="s.sound" aria-label="训练时的声音" @update:model-value="(v) => save({ sound: v })" />
  </SettingRow>
  <Separator />
  <SettingRow title="加油的形象" description="画布左边的形象，连对、升级、结束时会给你加油。屏幕不够宽时不显示。">
    <Switch :model-value="s.mascot" aria-label="加油的形象" @update:model-value="(v) => save({ mascot: v })" />
  </SettingRow>
  <Separator />
  <SettingRow title="准备好了" description="观看距离和屏幕尺寸调好以后，回到大厅开始训练。">
    <Button @click="finish">完成准备，回到大厅</Button>
  </SettingRow>
  <Separator />
  <SettingRow title="清空本机数据" description="把观看距离、屏幕尺寸、声音和加油形象恢复成默认值。">
    <AlertDialog v-model:open="resetting">
      <AlertDialogTrigger as-child><Button variant="destructive">清空本机数据</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>清空这台设备上的设置？</AlertDialogTitle>
          <AlertDialogDescription>会清掉这台设备上的观看距离和屏幕尺寸，并把声音和加油形象恢复成开启。账号里的训练记录和眼镜设置不受影响。</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="reset">清空</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </SettingRow>
</template>

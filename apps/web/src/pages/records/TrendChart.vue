<script setup lang="ts">
// 一张走势图：画在画布上，宽度跟着所在的卡片变。
// 正在加载时是占位条；加载失败时写明原因，可以重试；这个游戏还没练过时是一句说明
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { drawTrend, type Series } from "./trend";

const props = defineProps<{
  /** 图的名称，给读屏软件听 */
  name: string;
  series: Series[];
  /** 越小越好的指标：只有一个高度时往上留空白，不往下（往下可能低于 0） */
  lowerIsBetter?: boolean;
  loading?: boolean;
  error?: string;
  empty?: string;
}>();
const emit = defineEmits<{ retry: [] }>();

const host = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
let observer: ResizeObserver | undefined;

const hasData = computed(() => props.series.some((s) => s.points.length > 0));

/** 画布上的字读屏软件读不到：把每条线最近一次的数值写成一句话 */
const summary = computed(() =>
  props.series
    .filter((s) => s.points.length)
    .map((s) => `${s.label}最近一次 ${s.points[s.points.length - 1][1]}`)
    .join("，"),
);

function render(): void {
  const el = canvas.value;
  if (!el || !host.value || !hasData.value) return;
  drawTrend(el, host.value.clientWidth, props.series, props.lowerIsBetter);
}

onMounted(() => {
  // 卡片变宽变窄（换窗口、换筛选）时按新的宽度重画
  observer = new ResizeObserver(render);
  if (host.value) observer.observe(host.value);
});
watch(() => [props.series, props.lowerIsBetter, props.loading, props.error], render);
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div ref="host" class="mt-4 flex min-h-60 flex-col justify-center">
    <canvas v-show="hasData && !loading && !error" ref="canvas" class="h-60 w-full" role="img" :aria-label="summary ? `${name}的走势：${summary}` : name" />
    <Skeleton v-if="loading" class="h-60 w-full rounded-xl" />
    <p v-else-if="error" class="text-muted-foreground flex flex-wrap items-center justify-center gap-2" role="alert">
      <span>走势图没加载出来（{{ error }}）</span>
      <Button variant="link" class="p-0" @click="emit('retry')">重试</Button>
    </p>
    <p v-else-if="!hasData" class="text-muted-foreground text-center">{{ empty }}</p>
  </div>
</template>

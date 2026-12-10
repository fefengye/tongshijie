<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { loadSettings } from "@/core/settings";
import { startDemo } from "@/games/preview";

/** 首屏演示图：老虎慢慢进出笼子，戴上眼镜能看到它在笼子前后移动。离开页面时停下来 */
const canvas = ref<HTMLCanvasElement | null>(null);
let stop = (): void => {};

onMounted(() => {
  if (canvas.value) stop = startDemo(canvas.value, loadSettings());
});
onBeforeUnmount(() => stop());
</script>

<template>
  <canvas ref="canvas" class="block h-auto w-full" aria-hidden="true"></canvas>
</template>

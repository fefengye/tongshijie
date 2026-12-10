<script setup lang="ts">
import type { GameDef } from "@/games/types";
import { onMounted, ref } from "vue";
import { FEATURE, THUMB, paintThumb } from "@/games/preview";

/** 游戏卡片顶上的预览图：由游戏自己的代码现场画，和真实画面一致，戴上眼镜就是分眼的。
 *  画面自己带黑底。画布只管分辨率，显示的大小和裁法由外面给的样式定 */
const props = defineProps<{ game: GameDef; featured?: boolean }>();
const canvas = ref<HTMLCanvasElement | null>(null);

onMounted(() => {
  if (canvas.value) paintThumb(canvas.value, props.game, props.featured ? FEATURE : THUMB);
});
</script>

<template>
  <canvas ref="canvas" class="block" aria-hidden="true"></canvas>
</template>

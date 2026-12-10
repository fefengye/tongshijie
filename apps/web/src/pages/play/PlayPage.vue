<script setup lang="ts">
// 游戏页。游戏本身是纯 TypeScript + Canvas（见 games/），不进 Vue：这里只给它一个挂载的地方。
// 地址一变（换了一个游戏、换计划里的步骤）整个页面重建，路由上给它标了 redraw，旧的那一场随之收掉
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute, type LocationQuery } from "vue-router";
import { renderGame } from "@/games/page";

const route = useRoute();
const host = ref<HTMLElement>();
let cleanup: (() => void) | undefined;

/** 路由上的查询参数转成游戏用的 URLSearchParams（同名多值时取第一个；值可能是空的，当作空字符串） */
function queryOf(query: LocationQuery): URLSearchParams {
  return new URLSearchParams(Object.entries(query).map(([k, v]) => [k, Array.isArray(v) ? (v[0] ?? "") : (v ?? "")]));
}

onMounted(() => {
  cleanup = renderGame(host.value!, String(route.params.id), queryOf(route.query));
});
onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <!-- 游戏的类名按原来的刻度写在 styles/game.css 里，都挂在这个根下 -->
  <div ref="host" class="game-root" />
</template>

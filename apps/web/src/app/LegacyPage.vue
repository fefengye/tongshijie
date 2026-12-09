<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

/**
 * 把一个手写 DOM 的旧页面（ui/*.ts 里的 renderX）原样挂进 Vue 外壳。
 * draw 把页面画到 host 上，可以返回清理函数；stale() 告诉异步的页面「用户已经去了别处」。
 */
const props = defineProps<{ draw: (host: HTMLElement, stale: () => boolean) => unknown }>();

const host = ref<HTMLElement>();
let stale = false;
let cleanup: (() => void) | undefined;
let drawnHash = "";

function draw(): void {
  const out = props.draw(host.value!, () => stale);
  cleanup = typeof out === "function" ? (out as () => void) : undefined;
  drawnHash = location.hash;
}

// 旧页面操作完会 navigate 到当前地址来刷新内容（比如结束计划以后），这时只会收到一个地址没变的 hashchange
function onHashChange(): void {
  if (location.hash !== drawnHash) return;
  cleanup?.();
  host.value?.replaceChildren();
  draw();
  window.scrollTo(0, 0);
}

onMounted(() => {
  draw();
  window.addEventListener("hashchange", onHashChange);
});

onBeforeUnmount(() => {
  stale = true;
  window.removeEventListener("hashchange", onHashChange);
  cleanup?.();
  host.value?.replaceChildren();
});
</script>

<template>
  <div ref="host" class="legacy-root" />
</template>

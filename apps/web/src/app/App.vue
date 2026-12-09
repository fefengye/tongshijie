<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { Toaster } from "@/components/ui/sonner";

const route = useRoute();
// 旧页面每次地址变化（包括查询参数）都是整页重画的，用 key 让它重建。
// 迁到 Vue 的页面自己决定地址变了怎么更新，不给它加 key：换参数时不重建，填了一半的内容还在
const key = computed(() => (route.meta.redraw ? route.fullPath : undefined));
</script>

<template>
  <RouterView v-slot="{ Component }">
    <component :is="Component" :key="key" />
  </RouterView>
  <Toaster position="top-center" />
</template>

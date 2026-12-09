<script setup lang="ts">
import { Toaster } from "@/components/ui/sonner";
import "vue-sonner/style.css";
</script>

<template>
  <!-- 查询参数一变就重建页面：旧页面本来每次地址变化都是整页重画的 -->
  <RouterView v-slot="{ Component }">
    <component :is="Component" :key="$route.fullPath" />
  </RouterView>
  <Toaster position="top-center" />
</template>

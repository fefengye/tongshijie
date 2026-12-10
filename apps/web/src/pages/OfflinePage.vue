<script setup lang="ts">
// 连不上服务器时显示的整页提示。它不走路由：启动时连不上服务器就显示它（见 main.ts），点「重试」重新走一遍启动
import { Button } from "@/components/ui/button";
import AuthCard from "@/pages/auth/AuthCard.vue";

document.title = "连不上服务器 · 眼睛练习";

defineProps<{ retry: () => void }>();
</script>

<template>
  <AuthCard title="连不上服务器" description="页面需要连上服务端才能使用。请确认服务已经启动（开发时在仓库根目录运行 pnpm dev），然后重试。">
    <Button type="button" class="w-full" @click="retry">重试</Button>
  </AuthCard>
</template>

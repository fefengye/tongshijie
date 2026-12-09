<script setup lang="ts">
// 所有 Vue 页面共用的页脚：免责声明
import { DISCLAIMER } from "@/ui/layout";
</script>

<template>
  <footer class="mx-auto w-full max-w-page px-4 py-8 text-muted-foreground sm:px-8">
    <p>{{ DISCLAIMER }}训练中出现持续复视、头痛或恶心，请停练并就诊。</p>
    <p class="mt-2">红蓝眼镜分眼呈现 · 数据保存在服务器，仅本人账号可查看</p>
  </footer>
</template>

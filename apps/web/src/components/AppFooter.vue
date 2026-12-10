<script setup lang="ts">
// 所有 Vue 页面共用的页脚：免责声明。about 为 true 时末尾多一个回首页的「关于本站」（大厅用）
import { RouterLink } from "vue-router";
import { DISCLAIMER } from "@/ui/layout";

defineProps<{ about?: boolean }>();
</script>

<template>
  <footer class="mx-auto w-full max-w-page px-4 py-8 text-muted-foreground sm:px-8">
    <p>{{ DISCLAIMER }}训练中出现持续复视、头痛或恶心，请停练并就诊。</p>
    <p class="mt-2">
      红蓝眼镜分眼呈现 · 数据保存在服务器，仅本人账号可查看
      <template v-if="about">
        · <RouterLink to="/home" class="decoration-primary/40 underline-offset-4 hover:text-foreground hover:underline">关于本站</RouterLink>
      </template>
    </p>
  </footer>
</template>

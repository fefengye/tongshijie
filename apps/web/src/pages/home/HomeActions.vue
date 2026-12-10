<script setup lang="ts">
// 首页首屏和结尾的按钮。没登录是「注册并开始训练」和「已有账号，去登录」；已经登录的只有「进入大厅」。
// 注册按钮的文字跟着注册方式走：invite 为 true 是邀请码制
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import { useMe } from "@/composables/useMe";

defineProps<{ invite?: boolean }>();

const user = useMe();
</script>

<template>
  <!-- 手机上按钮各占一行 -->
  <div v-if="user" class="mt-4 flex flex-wrap gap-2 max-sm:flex-col">
    <Button size="lg" as-child class="max-sm:w-full">
      <RouterLink to="/">进入大厅</RouterLink>
    </Button>
  </div>
  <div v-else class="mt-4 flex flex-wrap gap-2 max-sm:flex-col">
    <Button size="lg" as-child class="max-sm:w-full">
      <RouterLink to="/register">{{ invite ? "用邀请码注册并开始训练" : "注册并开始训练" }}</RouterLink>
    </Button>
    <Button size="lg" variant="outline" as-child class="max-sm:w-full">
      <RouterLink to="/login">已有账号，去登录 →</RouterLink>
    </Button>
  </div>
</template>

<script setup lang="ts">
// 某一页的代码还在取的时候先显示它：整页居中一个转圈的图标
import { Spinner } from "@/components/ui/spinner";
</script>

<template>
  <div class="bg-background flex min-h-svh items-center justify-center">
    <Spinner class="size-8" />
  </div>
</template>

<script setup lang="ts">
// 站标：两片镜片叠在一起，红的一片和青的一片。红色和青色只出现在这里和红蓝预览图里
</script>

<template>
  <span class="relative inline-block h-3 w-5" aria-hidden="true">
    <span class="absolute top-0 left-0 inline-block size-3 rounded-full bg-brand-red mix-blend-multiply" />
    <span class="absolute top-0 right-0 inline-block size-3 rounded-full bg-brand-cyan mix-blend-multiply" />
  </span>
</template>

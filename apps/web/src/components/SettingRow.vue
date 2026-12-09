<script setup lang="ts">
// 一项设置：名称和说明，加一个控件。一行一项：左边名称和说明，右边控件；行与行之间的细线由外面加。
// 控件本身很宽的（自检图、比着尺子调的横线）用 wide：说明在上、控件在下
defineProps<{ title: string; description?: string; wide?: boolean }>();
</script>

<template>
  <div v-if="wide" class="flex flex-col gap-4 px-6 py-5">
    <div>
      <p class="leading-snug font-medium">{{ title }}</p>
      <p v-if="description" class="text-muted-foreground mt-2 max-w-2xl">{{ description }}</p>
    </div>
    <div class="flex flex-wrap items-center gap-4"><slot /></div>
  </div>
  <div v-else class="grid gap-x-6 gap-y-4 px-6 py-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center">
    <div class="min-w-0">
      <p class="leading-snug font-medium">{{ title }}</p>
      <p v-if="description" class="text-muted-foreground mt-2">{{ description }}</p>
    </div>
    <div class="flex flex-wrap items-center justify-end gap-3"><slot /></div>
  </div>
</template>

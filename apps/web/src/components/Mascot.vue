<script setup lang="ts">
// 吉祥物图片。文件在 apps/web/public/mascot/ 下，构建时原样拷贝。只是装饰，读屏软件会跳过它
withDefaults(defineProps<{ size?: number; file?: string }>(), { size: 128, file: "mascot-sticker.svg" });

// 地址跟着部署的目录走
const urlOf = (file: string): string => `${import.meta.env.BASE_URL}mascot/${file}`;
</script>

<template>
  <img :src="urlOf(file)" :width="size" :height="size" alt="" aria-hidden="true" class="block shrink-0 select-none object-contain" />
</template>

<script setup lang="ts">
// 首页的一块内容：上面一条细分隔线，然后是小标签和大标题，正文放在插槽里。
// 带 id 的几块要从顶栏跳过来：吸顶的顶栏挡住的那一段由全站的 scroll-padding-top 让出来（见 styles.css）
defineProps<{ id?: string; eyebrow: string; title: string }>();
</script>

<template>
  <section :id="id" class="border-t py-24 md:py-32">
    <p class="text-muted-foreground">{{ eyebrow }}</p>
    <h2 class="mt-2 text-32 leading-tight font-semibold tracking-tight md:text-40">{{ title }}</h2>
    <slot />
  </section>
</template>

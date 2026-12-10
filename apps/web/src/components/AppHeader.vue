<script setup lang="ts">
// 所有 Vue 页面共用的顶栏：左边站标，中间站内导航，右边当前登录的人
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { cn } from "@/lib/utils";
import BrandMark from "./BrandMark.vue";
import { useInitial, useMe } from "@/composables/useMe";

/** 站内导航。「训练游戏」和「我的」下面还有二级地址，按开头判断是不是当前页。
 *  short 是窄屏上的叫法：五项全称在手机上放不下 */
const LINKS: ReadonlyArray<{ to: string; label: string; short: string; prefix?: boolean }> = [
  { to: "/play", label: "训练游戏", short: "游戏", prefix: true },
  { to: "/plan", label: "计划", short: "计划" },
  { to: "/records", label: "训练记录", short: "记录" },
  { to: "/guide", label: "使用指南", short: "指南" },
  { to: "/account", label: "我的", short: "我的", prefix: true },
];

const route = useRoute();
const user = useMe();
const initial = useInitial();
const name = computed(() => user.value?.nickname || user.value?.email || "");
const active = (link: (typeof LINKS)[number]): boolean => (link.prefix ? route.path.startsWith(link.to) : route.path === link.to);
</script>

<template>
  <header class="bg-background/80 sticky top-0 z-10 border-b backdrop-blur">
    <div class="mx-auto flex h-16 w-full max-w-page items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8 md:gap-8">
      <RouterLink to="/" class="flex shrink-0 items-center gap-2" aria-label="眼睛练习 首页">
        <BrandMark />
        <span class="hidden text-24 font-semibold tracking-tight sm:inline">眼睛练习</span>
      </RouterLink>

      <nav class="flex items-center gap-0.5" aria-label="站内导航">
        <RouterLink
          v-for="link in LINKS"
          :key="link.to"
          :to="link.to"
          :class="cn('text-muted-foreground hover:bg-accent hover:text-foreground flex h-10 items-center rounded-lg px-1.5 text-sm font-medium whitespace-nowrap transition-colors sm:px-3', active(link) && 'bg-accent text-foreground')"
          :aria-current="active(link) ? 'page' : undefined"
          :aria-label="link.label"
        ><span class="sm:hidden">{{ link.short }}</span><span class="hidden sm:inline">{{ link.label }}</span></RouterLink>
      </nav>

      <!-- 头像只是装饰（点不开东西）：窄屏上要让位给导航 -->
      <div v-if="user" class="hidden shrink-0 items-center gap-3 sm:flex">
        <span class="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-full text-sm font-semibold" aria-hidden="true">{{ initial }}</span>
        <span class="hidden flex-col leading-tight lg:flex">
          <span class="text-sm font-medium">{{ name }}</span>
          <span class="text-muted-foreground">{{ user.email }}</span>
        </span>
      </div>
    </div>
  </header>
</template>

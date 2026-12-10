<script setup lang="ts">
// 首页的顶栏：左边站标，中间是这一页里的三处跳转（窄屏放不下，不显示），右边是登录、注册（已经登录的只有「进入大厅」）。
// 高度和大厅的顶栏一样（64），滚动时吸在顶上
import { RouterLink } from "vue-router";
import BrandMark from "@/components/BrandMark.vue";
import { Button } from "@/components/ui/button";
import { useMe } from "@/composables/useMe";
import { ANCHORS } from "./content";

// invite 为 true 时是邀请码制，注册按钮的文字跟着变
defineProps<{ invite?: boolean; jump: (id: string) => void }>();

const user = useMe();
</script>

<template>
  <header class="bg-background/80 sticky top-0 z-10 border-b backdrop-blur">
    <div class="mx-auto flex h-16 w-full max-w-page items-center justify-between gap-4 px-4 sm:px-8 md:gap-8">
      <!-- 站标点了回根地址：没登录还是首页，已经登录的进大厅 -->
      <RouterLink to="/" class="flex shrink-0 items-center gap-2" aria-label="眼睛练习 首页">
        <BrandMark />
        <span class="text-24 font-semibold tracking-tight">眼睛练习</span>
        <span class="text-muted-foreground hidden xl:inline">同时视 · 融合 · 立体视</span>
      </RouterLink>

      <nav class="hidden items-center lg:flex" aria-label="页内导航">
        <button
          v-for="a in ANCHORS"
          :key="a.id"
          type="button"
          class="text-muted-foreground hover:bg-accent hover:text-foreground flex h-10 cursor-pointer items-center rounded-lg px-3 text-sm font-medium transition-colors"
          @click="jump(a.id)"
        >{{ a.label }}</button>
      </nav>

      <div class="flex shrink-0 items-center gap-2">
        <Button v-if="user" as-child>
          <RouterLink to="/">进入大厅</RouterLink>
        </Button>
        <template v-else>
          <Button variant="ghost" as-child>
            <RouterLink to="/login">登录</RouterLink>
          </Button>
          <Button as-child>
            <RouterLink to="/register">{{ invite ? "邀请码注册" : "注册" }}</RouterLink>
          </Button>
        </template>
      </div>
    </div>
  </header>
</template>

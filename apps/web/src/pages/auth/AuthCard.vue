<script setup lang="ts">
// 登录、注册这两页的版面：一张卡片在窗口里垂直居中，卡片下面是页脚。
// 卡片顶部左边是吉祥物，右边是站名和这一页的标题
import BrandMark from "@/components/BrandMark.vue";
import AppFooter from "@/components/AppFooter.vue";
import Mascot from "@/components/Mascot.vue";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

defineProps<{ title: string; description: string }>();
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col">
    <main class="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
      <Card class="w-full max-w-md shadow-card">
        <CardHeader>
          <div class="flex items-center gap-4">
            <Mascot :size="96" class="max-sm:size-16" />
            <div>
              <div class="flex items-center gap-2">
                <BrandMark />
                <span class="text-24 font-semibold tracking-tight">眼睛练习</span>
              </div>
              <h1 class="mt-1 text-32 leading-tight font-semibold tracking-tight">{{ title }}</h1>
              <p class="text-muted-foreground mt-1">{{ description }}</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <slot />
        </CardContent>
      </Card>
    </main>
    <!-- 这一页只有一张居中的卡片，页脚也跟着居中（别的页面是靠左的） -->
    <AppFooter class="text-center" />
  </div>
</template>

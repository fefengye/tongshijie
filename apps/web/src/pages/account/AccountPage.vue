<script setup lang="ts">
import { computed, type Component } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { accountTab, type AccountTab } from "@/core/router";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import DataSection from "./sections/DataSection.vue";
import DeviceSection from "./sections/DeviceSection.vue";
import GlassesSection from "./sections/GlassesSection.vue";
import ProfileSection from "./sections/ProfileSection.vue";
import SecuritySection from "./sections/SecuritySection.vue";
import { TABS } from "./settings";

const SECTIONS = { security: SecuritySection, profile: ProfileSection, glasses: GlassesSection, device: DeviceSection, data: DataSection } satisfies Record<AccountTab, Component>;

const route = useRoute();
const tab = computed(() => accountTab(String(route.params.tab ?? "")));
const current = computed(() => TABS.find((t) => t.key === tab.value) ?? TABS[0]);

document.title = "我的 · 眼睛练习";
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <AppHeader />

    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 py-10 sm:px-8">
      <h1 class="text-32 font-semibold tracking-tight">我的</h1>
      <p class="text-muted-foreground mt-2">账号、登录安全、基本资料，以及眼镜和这台设备的设置。</p>

      <div class="mt-8 grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav class="lg:sticky lg:top-24 self-start" aria-label="我的">
          <ul class="flex flex-wrap gap-1 lg:flex-col">
            <li v-for="t in TABS" :key="t.key">
              <RouterLink
                :to="`/account/${t.key}`"
                :class="cn('text-muted-foreground hover:bg-accent hover:text-foreground flex h-10 items-center rounded-lg px-3 text-sm font-medium transition-colors', t.key === tab && 'bg-accent text-accent-foreground')"
                :aria-current="t.key === tab ? 'page' : undefined"
              >{{ t.label }}</RouterLink>
            </li>
          </ul>
        </nav>

        <Card class="max-w-5xl">
          <CardHeader>
            <CardTitle>{{ current.label }}</CardTitle>
            <CardDescription>{{ current.description }}</CardDescription>
          </CardHeader>
          <CardContent class="px-0">
            <!-- 五节都建好，只显示选中的那一节：在一节里填了一半的内容，换到别的节再回来还在 -->
            <section v-for="t in TABS" v-show="t.key === tab" :key="t.key" :aria-label="t.label">
              <component :is="SECTIONS[t.key]" />
            </section>
          </CardContent>
        </Card>
      </div>
    </main>

    <AppFooter />
  </div>
</template>

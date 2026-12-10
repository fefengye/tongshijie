<script setup lang="ts">
import { SearchIcon, SearchXIcon } from "@lucide/vue";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { phoriaOf } from "@/core/phoria";
import { FILTERS, catalog, type Filter } from "@/games/catalog";
import { GAMES } from "@/games/registry";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import GameCard from "@/components/GameCard.vue";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useMe } from "@/composables/useMe";

document.title = "训练游戏 · 眼睛练习";

const route = useRoute();
const router = useRouter();
const user = useMe();
const query = ref("");

/** 选中的类别写在地址上（#/play?cat=fusion）：大厅的三块入口带着它过来，刷新以后还是选中的那一类 */
const cat = computed<Filter>(() => FILTERS.find((f) => f.value === route.query.cat)?.value ?? "all");
/** 几类游戏、每类里的几个小节和各自的先后，见 games/catalog.ts */
const sections = computed(() => catalog(GAMES, cat.value, query.value, phoriaOf(user.value)));

// 点已经选中的那一项时，框架交回来的是空的：当作回到「全部」
function pickFilter(value: unknown): void {
  const next = FILTERS.find((f) => f.value === value)?.value ?? "all";
  void router.replace({ query: next === "all" ? {} : { cat: next } });
}
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <AppHeader />
    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 pb-24 sm:px-8">
      <header class="pt-2">
        <h1 class="text-32 font-semibold tracking-tight">训练游戏</h1>
        <p class="text-muted-foreground mt-2 max-w-3xl">从同时视、双眼融合到立体视，每一类里入门的排在前面。挑一个就能开始，这样练的一场算自由练习，不计入计划。</p>
      </header>

      <!-- 筛选条：类别和搜索。宽屏上吸在顶栏下面，翻到哪一类都能直接换 -->
      <div class="mt-6 flex flex-col gap-4 lg:sticky lg:top-16 lg:z-5 lg:-mx-8 lg:flex-row lg:items-center lg:justify-between lg:bg-background lg:px-8 lg:py-2">
        <ToggleGroup :model-value="cat" type="single" variant="outline" :spacing="1" aria-label="按类别筛选" @update:model-value="pickFilter">
          <ToggleGroupItem v-for="f in FILTERS" :key="f.value" :value="f.value">{{ f.label }}</ToggleGroupItem>
        </ToggleGroup>
        <div class="relative w-full lg:w-80">
          <SearchIcon class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" aria-hidden="true" />
          <Input v-model="query" type="search" placeholder="找游戏：名称或玩法" aria-label="搜索游戏" class="pl-10" />
        </div>
      </div>

      <Empty v-if="sections.length === 0" class="mt-8">
        <EmptyHeader>
          <EmptyMedia variant="icon"><SearchXIcon /></EmptyMedia>
          <EmptyTitle>没有匹配的游戏</EmptyTitle>
          <EmptyDescription>换个关键词试试。</EmptyDescription>
        </EmptyHeader>
      </Empty>

      <section v-for="s in sections" :key="s.id" class="mt-16" :aria-labelledby="`cat-${s.id}`">
        <header>
          <h2 :id="`cat-${s.id}`" class="text-24 font-semibold tracking-tight">{{ s.name }}</h2>
          <p class="text-muted-foreground mt-1">{{ s.line }}</p>
        </header>
        <!-- 双眼融合分三个小节，各有一行小标题；别的类别不分小节，卡片直接跟在类别下面 -->
        <template v-for="p in s.subs" :key="p.id">
          <h3 v-if="p.name" class="mt-10 flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge variant="outline">{{ p.name }}</Badge>
            <span class="text-muted-foreground">{{ p.line }}</span>
          </h3>
          <div class="grid gap-4 md:grid-cols-2 2xl:grid-flow-dense 2xl:grid-cols-3 2xl:gap-6" :class="p.name ? 'mt-4' : 'mt-6'">
            <GameCard v-for="(g, i) in p.games" :key="g.id" :game="g" :featured="i === 0" :wide="i === 4 && i === p.games.length - 1" />
          </div>
        </template>
      </section>
    </main>
    <AppFooter about />
  </div>
</template>

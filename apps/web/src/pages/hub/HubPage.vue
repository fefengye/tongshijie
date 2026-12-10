<script setup lang="ts">
import { SearchIcon, SearchXIcon } from "@lucide/vue";
import { useMediaQuery } from "@vueuse/core";
import { computed, ref } from "vue";
import { fmtAmount, fmtArcsec } from "@/core/format";
import { loadSettings } from "@/core/settings";
import { bestStereo, lastRange } from "@/core/stats";
import { GAMES } from "@/games/registry";
import { CATEGORIES } from "@/games/types";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import Mascot from "@/components/Mascot.vue";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { todayCall } from "@/composables/todayCall";
import { usePlans } from "@/composables/usePlans";
import { useStats } from "@/composables/useStats";
import { group, type Filter } from "./filter";
import GameCard from "@/components/GameCard.vue";
import HubNotices from "./HubNotices.vue";
import TodayCard from "./TodayCard.vue";

document.title = "眼睛练习 · 三级视训练";

const STEREO_GAMES = ["near-balls", "hidden-e", "ring-depth"];
const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [{ value: "all", label: "全部" }, ...CATEGORIES.map((c) => ({ value: c.id, label: c.name }))];

const settings = loadSettings();
const all = useStats();
const cur = usePlans();
const call = computed(() => (cur.value ? todayCall(cur.value) : null));
/** 现在的水平：清晰单视的范围和立体视锐 */
const range = computed(() => lastRange(all.value));
const stereo = computed(() => bestStereo(all.value, STEREO_GAMES));

// 屏幕不够高时「今天」卡片里的演示图不显示，首屏才放得下
const shortScreen = useMediaQuery("(max-height: 884px) and (min-width: 80rem)");

const cat = ref<Filter>("all");
const query = ref("");
// 点已经选中的那一项时，框架交回来的是空的：当作回到「全部」
function pickFilter(value: unknown): void {
  cat.value = FILTERS.find((f) => f.value === value)?.value ?? "all";
}

/** 大厅上要显示的几类（见 filter.ts 的 group） */
const sections = computed(() => group(GAMES, cat.value, query.value));
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <AppHeader />
    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 sm:px-8">
      <!-- 提示条和首屏一起占满一屏（去掉顶栏和上下留白）：有提示条时首屏只占剩下的高度，不会被挤到折叠线以下 -->
      <div class="flex flex-col xl:min-h-[calc(100dvh-9rem)]">
        <HubNotices />

        <!-- 首屏：左边标题和按钮，右边「今天」；1280 以前上下排 -->
        <section class="flex flex-1 flex-col gap-8 pt-2 xl:grid xl:grid-cols-[minmax(0,1fr)_36rem] xl:items-center xl:gap-12 2xl:gap-20" aria-labelledby="hub-title">
          <div class="flex flex-col">
            <!-- 吉祥物站在标题旁边；手机上标题要占满一行，吉祥物排在标题上面 -->
            <div class="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
              <Mascot :size="128" class="motion-safe:animate-float max-sm:size-10" />
              <div>
                <p class="text-primary mb-2">三级视功能 · 自助训练</p>
                <h1 id="hub-title" class="text-40 font-semibold tracking-tight lg:text-56">两只眼睛，<br />一起看清楚。</h1>
              </div>
            </div>
            <p class="text-muted-foreground mt-3 max-w-3xl lg:text-24">
              戴上红蓝眼镜，从同时视、双眼融合练到立体视，每天十来分钟。{{ settings.ready ? "" : "第一次用，先花一分钟完成「我的」里的本机设置。" }}
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <Button size="lg" as-child>
                <RouterLink :to="call ? call.startTo : '/plan'">{{ call ? call.startLabel : "制定训练计划" }}</RouterLink>
              </Button>
              <Button size="lg" variant="outline" as-child>
                <RouterLink :to="settings.ready ? '/guide' : '/account/device'">{{ settings.ready ? "怎么练" : "先去准备" }}</RouterLink>
              </Button>
            </div>
            <Separator class="mt-5" />
            <dl class="mt-4 flex flex-wrap gap-x-8 gap-y-2">
              <div>
                <dt class="text-muted-foreground">清晰单视范围</dt>
                <dd class="text-24 font-semibold tabular-nums">{{ range ? `散开 ${fmtAmount(range.bi, 0)} ～ 集合 ${fmtAmount(range.bo, 0)}` : "还没测过" }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">立体视锐</dt>
                <dd class="text-24 font-semibold tabular-nums">{{ stereo !== null ? fmtArcsec(stereo) : "还没测过" }}</dd>
              </div>
            </dl>
          </div>
          <TodayCard class="mx-auto w-full max-w-xl xl:max-w-none" :demo="!shortScreen" />
        </section>
      </div>

      <!-- 筛选条：类别和搜索，排在游戏列表上面 -->
      <div class="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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

      <section v-for="s in sections" :key="s.id" class="mt-16 flex flex-col gap-6" :aria-labelledby="`cat-${s.id}`">
        <header>
          <h2 :id="`cat-${s.id}`" class="text-24 font-semibold tracking-tight">{{ s.name }}</h2>
          <p class="text-muted-foreground mt-1">{{ s.line }}</p>
        </header>
        <div class="grid gap-4 md:grid-cols-2 2xl:grid-flow-dense 2xl:grid-cols-3 2xl:gap-6">
          <GameCard v-for="(g, i) in s.games" :key="g.id" :game="g" :featured="i === 0" :wide="i === 4 && i === s.games.length - 1" />
        </div>
      </section>
    </main>
    <AppFooter about />
  </div>
</template>

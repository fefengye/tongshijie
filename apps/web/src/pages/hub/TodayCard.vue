<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import { computed } from "vue";
import { fmtMinutes } from "@/core/format";
import { minutesOfLastDays, streakOf } from "@/core/stats";
import { findGame } from "@/games/registry";
import { CATEGORY_NAMES, type GameDef } from "@/games/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { playRoute, todayCall } from "@/composables/todayCall";
import { usePlans } from "@/composables/usePlans";
import { useStats } from "@/composables/useStats";
import HeroDemo from "@/components/HeroDemo.vue";

/** 大厅首屏右边「今天」的卡片：顶上是红蓝演示图，下面是今天练了多少、连续几天，以及进行中的计划今天练到哪了。
 *  demo 为 false 时不放演示图（屏幕不够高的时候，首屏才放得下） */
defineProps<{ demo?: boolean }>();

const all = useStats();
const cur = usePlans();
const minutes = computed(() => minutesOfLastDays(all.value, 1));
const streak = computed(() => streakOf(all.value));
const call = computed(() => (cur.value ? todayCall(cur.value) : null));

/** 这个计划一天要练多久 */
const daily = computed(() => {
  const p = cur.value?.plan;
  return p ? p.steps.reduce((sum, s) => sum + (findGame(s.gameId)?.seconds ?? 0), 0) * p.perDay : 0;
});

interface Row {
  game: GameDef;
  index: number;
  load?: number;
  /** 这一步今天完成了几遍（最多算到每天的遍数） */
  count: number;
  done: boolean;
  to: RouteLocationRaw;
}

const rows = computed<Row[]>(() => {
  const c = cur.value;
  if (!c) return [];
  const perDay = c.today.perDay;
  return c.plan.steps.flatMap((s, index) => {
    const game = findGame(s.gameId);
    if (!game) return [];
    const count = Math.min(c.today.stepCounts[index] ?? 0, perDay);
    return { game, index, load: s.load, count, done: count >= perDay, to: playRoute(c.plan, index) };
  });
});

/** 圆圈里的记号：每天要多遍时写几遍，否则练完打勾、没练写第几步 */
const mark = (row: Row): string => {
  const perDay = cur.value?.today.perDay ?? 1;
  return perDay > 1 ? `${row.count}/${perDay}` : row.done ? "✓" : String(row.index + 1);
};
const markText = (row: Row): string => {
  const perDay = cur.value?.today.perDay ?? 1;
  return perDay > 1 ? `今天 ${row.count}/${perDay}` : row.done ? "已完成" : `第 ${row.index + 1} 步`;
};
</script>

<template>
  <section class="bg-card ring-foreground/10 overflow-hidden rounded-xl ring-1" aria-label="今天">
    <div v-if="demo" class="bg-black">
      <HeroDemo />
      <p class="text-inverse-muted px-4 py-2 text-center">戴上眼镜看：老虎会在笼子里外移动</p>
    </div>
    <div class="flex flex-col gap-6 p-6">
      <div class="flex items-end justify-between">
        <p>
          <span class="text-muted-foreground block">今天已练</span>
          <span class="text-56 leading-none font-semibold tabular-nums">{{ minutes }}</span>
          <span class="text-muted-foreground ml-1">分钟</span>
        </p>
        <p class="text-muted-foreground text-right">
          <b class="block text-24 leading-tight font-semibold tabular-nums">{{ streak }}</b>
          天连续
        </p>
      </div>

      <div v-if="cur && call" class="flex flex-col gap-2">
        <div class="flex flex-wrap items-baseline justify-between gap-x-2">
          <h2 class="text-24 font-semibold tracking-tight">{{ cur.plan.name }}</h2>
          <span class="text-muted-foreground">第 {{ cur.plan.seq }} 阶段 · 约 {{ fmtMinutes(daily) }}</span>
        </div>
        <ol class="flex flex-col gap-1">
          <li v-for="row in rows" :key="row.index">
            <RouterLink :to="row.to" class="hover:bg-muted grid grid-cols-[2rem_minmax(0,1fr)_auto_auto] items-center gap-x-2 rounded-lg px-2 py-1 transition-colors sm:gap-x-4">
              <span :class="cn('flex size-8 items-center justify-center rounded-full border border-input text-muted-foreground tabular-nums', row.done && 'border-transparent bg-primary text-primary-foreground')" aria-hidden="true">{{ mark(row) }}</span>
              <span class="flex min-w-0 flex-wrap items-center gap-2 font-semibold" :class="row.done && 'text-muted-foreground'">
                <span class="sr-only">{{ markText(row) }}</span>
                {{ row.game.name }}
                <Badge v-if="row.load" variant="info">负荷 +{{ row.load }}Δ</Badge>
              </span>
              <span class="text-muted-foreground hidden sm:inline">{{ CATEGORY_NAMES[row.game.category] }}</span>
              <span class="text-muted-foreground min-w-18 text-right tabular-nums">{{ fmtMinutes(row.game.seconds) }}</span>
            </RouterLink>
          </li>
        </ol>
        <p class="text-muted-foreground">{{ call.note }}</p>
        <Button v-if="call.to" as-child class="mt-2">
          <RouterLink :to="call.to">{{ call.label }}</RouterLink>
        </Button>
      </div>
      <div v-else class="flex flex-col gap-2">
        <h2 class="text-24 font-semibold tracking-tight">还没有进行中的计划</h2>
        <p class="text-muted-foreground">排一份每天练什么：从游戏里挑几项排好顺序，定好每周练几天、每天几遍。</p>
        <Button as-child class="mt-2">
          <RouterLink to="/plan">制定训练计划</RouterLink>
        </Button>
      </div>
    </div>
  </section>
</template>

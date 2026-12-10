<script setup lang="ts">
import type { SessionQuery, SessionView } from "@eye/shared";
import type { AcceptableValue } from "reka-ui";
import { ChartLineIcon } from "@lucide/vue";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { client, messageOf, request } from "@/core/api";
import { fmtDate, fmtMinutes } from "@/core/format";
import { phoriaOf } from "@/core/phoria";
import { minutesOfLastDays, streakOf } from "@/core/stats";
import { daysBefore, localDateOf } from "@/core/storage";
import { GAMES, findGame } from "@/games/registry";
import type { ResultRow } from "@/games/types";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { useMe } from "@/composables/useMe";
import { useStats } from "@/composables/useStats";
import { focusChartOf } from "./focus";
import StatTile from "./StatTile.vue";
import TrendChart from "./TrendChart.vue";
import { BLUE, GRAY, toPoints, type Series } from "./trend";

document.title = "训练记录 · 眼睛练习";

const all = useStats();
// 结算里每一行的说明按隐斜类型换
const phoria = phoriaOf(useMe().value);
const empty = computed(() => (all.value?.count ?? 0) === 0);

// ---- 顶上的几个数 ----
const tiles = computed(() => [
  { label: "总次数", value: String(all.value?.count ?? 0), unit: "次" },
  { label: "累计", value: String(Math.round((all.value?.seconds ?? 0) / 60)), unit: "分钟" },
  { label: "连续", value: String(streakOf(all.value)), unit: "天" },
  { label: "今天", value: String(minutesOfLastDays(all.value, 1)), unit: "分钟" },
  // 「近 7 天」排在最后：窄屏时占满一行，平板上占两个的位置，宽屏上和别的一样宽
  { label: "近 7 天", value: String(minutesOfLastDays(all.value, 7)), unit: "分钟", wide: true },
]);

// ---- 最近 30 天，一格一天 ----
const STRIP_DAYS = 30;
/** 当天练了几场 → 颜色的深浅 */
const LEVELS = ["bg-muted", "bg-primary/25", "bg-primary/55", "bg-primary"] as const;
const LEVEL_NAMES = ["没练", "1 场", "2 场", "3 场以上"] as const;
const strip = computed(() => {
  const today = localDateOf();
  return Array.from({ length: STRIP_DAYS }, (_, i) => {
    const date = daysBefore(today, STRIP_DAYS - 1 - i);
    const count = all.value?.perDay[date]?.count ?? 0;
    return { date, count, level: count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : 3 };
  });
});
/** 这 30 天里有几天练了、一共几场 */
const stripDays = computed(() => strip.value.filter((c) => c.count > 0).length);
const stripCount = computed(() => strip.value.reduce((sum, c) => sum + c.count, 0));

// ---- 三张走势图，各自加载：一张没加载出来不影响别的 ----
/** 某个游戏某个指标的历史点。positive 时去掉 0 和负数（没测出来） */
const seriesOf = (game: string, metric: string, positive = false) =>
  request(() => client.api.sessions.series.$get({ query: { game, metric } })).then((points) => toPoints(points, positive));

interface Chart {
  title: string;
  note: string;
  /** 这个游戏一次都没练过时显示的话 */
  empty: string;
  lowerIsBetter: boolean;
  /** 占满一行（宽屏时前两张并排，它排在下面） */
  wide?: boolean;
  /** 去取这张图上的几条线 */
  load: () => Promise<Series[]>;
  series: Series[];
  loading: boolean;
  error: string;
}
/** 「保持」那张图：几条线都是各游戏的峰值 */
function focusChart(focus: ReturnType<typeof focusChartOf>): Chart {
  return {
    title: focus.title,
    note: focus.note,
    empty: focus.empty,
    lowerIsBetter: false,
    load: async () => {
      const lists = await Promise.all(focus.series.map((s) => seriesOf(s.gameId, "peak")));
      return lists.map((points, i) => ({ label: focus.series[i]!.label, color: i === 0 ? BLUE : GRAY, points }));
    },
    series: [],
    loading: true,
    error: "",
  };
}
const charts = ref<Chart[]>([
  // 第一张跟着隐斜类型走：外隐斜看集合，内隐斜看散开，还没确定时两个方向各一条线
  focusChart(focusChartOf(phoria)),
  {
    title: "清晰单视范围",
    note: "「拉近推远」里测到的模糊点，散开和集合两个方向。",
    empty: "还没做过「拉近推远」的测量。",
    lowerIsBetter: false,
    load: async () => {
      const [bo, bi] = await Promise.all([seriesOf("vergence-range", "bo", true), seriesOf("vergence-range", "bi", true)]);
      return [
        { label: "集合", color: BLUE, points: bo },
        { label: "散开", color: GRAY, points: bi },
      ];
    },
    series: [],
    loading: true,
    error: "",
  },
  {
    title: "立体视锐",
    note: "三个立体视游戏的结果，越小越精细。",
    empty: "还没练过立体视。",
    lowerIsBetter: true,
    wide: true,
    load: async () => {
      const [balls, hidden, ring] = await Promise.all([
        seriesOf("near-balls", "threshold", true),
        seriesOf("hidden-e", "threshold", true),
        seriesOf("ring-depth", "threshold", true),
      ]);
      return [{ label: "立体视", color: BLUE, points: [...balls, ...hidden, ...ring].sort((a, b) => a[0] - b[0]) }];
    },
    series: [],
    loading: true,
    error: "",
  },
]);

async function loadChart(c: Chart): Promise<void> {
  c.loading = true;
  c.error = "";
  try {
    c.series = await c.load();
  } catch (err) {
    c.error = messageOf(err);
  } finally {
    c.loading = false;
  }
}

// ---- 记录列表：筛选，加载更多 ----
const ALL = "all";
const KINDS: ReadonlyArray<{ value: SessionQuery["kind"]; label: string }> = [
  { value: "all", label: "全部" },
  { value: "plan", label: "计划内" },
  { value: "free", label: "自由练习" },
];
const game = ref(ALL);
const kind = ref<SessionQuery["kind"]>("all");
const rows = ref<SessionView[]>([]);
const next = ref<string | null>(null);
/** 从头加载（刚打开、换了筛选）。加载期间原来的记录还留着，不闪一下空白 */
const loading = ref(false);
const loadingMore = ref(false);
const error = ref("");
// 每次加载记一个编号：加载途中换了筛选，之前那一次的结果到了也不采用
let seq = 0;

async function load(more: boolean): Promise<void> {
  const id = ++seq;
  const cursor = more ? next.value : null;
  if (more) loadingMore.value = true;
  else {
    next.value = null;
    loading.value = true;
  }
  error.value = "";
  try {
    const page = await request(() =>
      client.api.sessions.$get({ query: { ...(game.value === ALL ? {} : { game: game.value }), kind: kind.value, ...(cursor ? { cursor } : {}) } }),
    );
    if (id !== seq) return;
    // 从头加载时用新的结果换掉留着的那份旧记录，往下加载才是接在后面
    rows.value = more ? [...rows.value, ...page.sessions] : page.sessions;
    next.value = page.next;
  } catch (err) {
    if (id !== seq) return;
    error.value = messageOf(err);
  } finally {
    if (id === seq) {
      loading.value = false;
      loadingMore.value = false;
    }
  }
}

/** 按钮组发来的值：单选时是一个字符串，再点一次已经选中的项时是空的（不取消选择） */
function pickKind(value: AcceptableValue | AcceptableValue[]): void {
  if (value === "all" || value === "plan" || value === "free") kind.value = value;
}

/** 没加载出来的那一次重来：原来是在往下加载就接着加载，否则从头 */
function retry(): void {
  void load(rows.value.length > 0 && next.value !== null);
}

/** 这一场的成绩：各游戏自己的指标，一项一块 */
function results(s: SessionView): ResultRow[] {
    return findGame(s.gameId)?.result?.(s.metrics, phoria) ?? [];
}

const dayText = (date: string): string => date.slice(5);

watch([game, kind], () => void load(false));
onMounted(() => {
  // 一条记录都没有：下面几块不显示，也就不用去取
  if (empty.value) return;
  void load(false);
  for (const c of charts.value) void loadChart(c);
});
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <AppHeader />

    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 py-10 sm:px-8">
      <h1 class="text-32 font-semibold tracking-tight">训练记录</h1>
      <p class="text-muted-foreground mt-2">只和自己比。数值受屏幕、距离和当天状态影响，趋势比单次数值更有参考价值。</p>

      <div class="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatTile v-for="t in tiles" :key="t.label" :label="t.label" :value="t.value" :unit="t.unit" :class="t.wide && 'col-span-2 xl:col-span-1'" />
      </div>

      <Card v-if="empty" class="mt-8">
        <Empty class="py-4">
          <EmptyHeader>
            <EmptyMedia variant="icon"><ChartLineIcon /></EmptyMedia>
            <EmptyTitle>还没有记录</EmptyTitle>
            <EmptyDescription>完成任意一个游戏后，成绩和趋势会出现在这里。</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button as-child><RouterLink to="/play">去挑一个游戏开始</RouterLink></Button>
          </EmptyContent>
        </Empty>
      </Card>

      <template v-else>
        <Card class="mt-6">
          <CardHeader>
            <CardTitle>最近 {{ STRIP_DAYS }} 天</CardTitle>
            <CardDescription>一格一天，颜色越深，那天练得越多。</CardDescription>
          </CardHeader>
          <CardContent>
            <!-- 手机上分两行；再宽是一整行，最宽 896（格子约 26 像素见方，再大就太粗了），右边写这 30 天的合计。
                 格子只有悬停提示，读屏软件读不到，合计那句同时是给读屏软件听的 -->
            <div class="mt-4 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div class="grid min-w-0 flex-1 grid-cols-15 gap-1 md:grid-cols-30 lg:max-w-4xl" aria-hidden="true">
                <span
                  v-for="cell in strip"
                  :key="cell.date"
                  class="aspect-square w-full rounded-xs"
                  :class="LEVELS[cell.level]"
                  :title="`${cell.date}：${cell.count ? `练了 ${cell.count} 场` : '没练'}`"
                />
              </div>
              <p class="text-muted-foreground sr-only xl:not-sr-only xl:shrink-0 xl:text-right">
                这 {{ STRIP_DAYS }} 天里练了
                <b class="text-foreground font-semibold tabular-nums">{{ stripDays }}</b>
                天，共
                <b class="text-foreground font-semibold tabular-nums">{{ stripCount }}</b>
                场
              </p>
            </div>
            <div class="text-muted-foreground mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span v-for="(name, level) in LEVEL_NAMES" :key="name" class="inline-flex items-center gap-2">
                <span class="size-3 rounded-xs" :class="LEVELS[level]" aria-hidden="true" />{{ name }}
              </span>
              <span class="ml-auto">{{ dayText(strip[0]!.date) }} 至 {{ dayText(strip[strip.length - 1]!.date) }}</span>
            </div>
          </CardContent>
        </Card>

        <div class="mt-6 grid gap-6 lg:grid-cols-2">
          <Card v-for="c in charts" :key="c.title" :class="cn(c.wide && 'lg:col-span-2')">
            <CardHeader>
              <CardTitle>{{ c.title }}</CardTitle>
              <CardDescription>{{ c.note }}</CardDescription>
            </CardHeader>
            <!-- 手机上卡片两侧不留白，图才有 320 宽，图上的字不会被缩小（图自己左右有留白） -->
            <CardContent class="px-0 sm:px-6">
              <TrendChart :name="c.title" :series="c.series" :lower-is-better="c.lowerIsBetter" :loading="c.loading" :error="c.error" :empty="c.empty" @retry="loadChart(c)" />
            </CardContent>
          </Card>
        </div>

        <Card class="mt-6">
          <CardHeader class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle class="flex items-center gap-2">
              记录
              <span v-if="rows.length" class="text-muted-foreground text-sm font-normal">已显示 {{ rows.length }} 条</span>
              <Spinner v-if="loading && rows.length" class="size-4" />
            </CardTitle>
            <div class="flex flex-wrap items-center gap-2">
              <ToggleGroup :model-value="kind" type="single" aria-label="按练习的性质筛选" @update:model-value="pickKind">
                <ToggleGroupItem v-for="k in KINDS" :key="k.value" :value="k.value">{{ k.label }}</ToggleGroupItem>
              </ToggleGroup>
              <Select v-model="game">
                <SelectTrigger class="w-48" aria-label="按游戏筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem :value="ALL">全部游戏</SelectItem>
                    <SelectItem v-for="g in GAMES" :key="g.id" :value="g.id">{{ g.name }}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <!-- 表格最窄 576：再窄就在卡片里横向滚动，不把每一栏挤窄（和原来的页面一样） -->
            <Table v-if="rows.length" class="min-w-xl" :aria-busy="loading">
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>游戏</TableHead>
                  <TableHead>得分</TableHead>
                  <TableHead>成绩</TableHead>
                  <TableHead>用时</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="s in rows" :key="s.id">
                  <TableCell class="py-3 whitespace-nowrap tabular-nums">{{ fmtDate(Date.parse(s.endedAt)) }}</TableCell>
                  <TableCell class="py-3 whitespace-normal">
                    <div class="flex flex-wrap items-center gap-2">
                      <span>{{ findGame(s.gameId)?.name ?? s.gameId }}</span>
                      <Badge v-if="s.early" variant="warning">提前结束</Badge>
                      <Badge variant="secondary">{{ s.planId ? "计划内" : "自由练习" }}</Badge>
                      <Badge v-if="s.imported" variant="secondary">导入</Badge>
                    </div>
                  </TableCell>
                  <TableCell class="py-3 text-muted-foreground whitespace-nowrap tabular-nums">{{ s.score }}</TableCell>
                  <!-- 每项成绩是一小块：放不下时整块换行，再放不下名称和数值之间换行，不会把一栏挤成一个字一行 -->
                  <TableCell class="py-3 whitespace-normal">
                    <div class="flex flex-wrap gap-x-4 gap-y-1">
                      <span v-for="r in results(s)" :key="r.label" class="inline-flex flex-wrap gap-x-2">
                        <span class="whitespace-nowrap">{{ r.label }}</span>
                        <span class="whitespace-nowrap tabular-nums">{{ r.value }}</span>
                      </span>
                    </div>
                  </TableCell>
                  <TableCell class="py-3 text-muted-foreground whitespace-nowrap tabular-nums">{{ fmtMinutes(s.seconds) }}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <div v-else-if="loading" class="flex flex-col gap-4" aria-busy="true" aria-label="正在加载记录">
              <Skeleton v-for="i in 5" :key="i" class="h-8 w-full rounded-lg" />
            </div>
            <p v-else-if="error" class="text-muted-foreground flex flex-wrap items-center justify-center gap-2 py-8" role="alert">
              <span>记录没加载出来（{{ error }}）</span>
              <Button variant="link" class="p-0" @click="retry">重试</Button>
            </p>
            <p v-else class="text-muted-foreground py-8 text-center">没有符合条件的记录</p>

            <div v-if="rows.length" class="flex flex-col items-center gap-2 pt-4">
              <p v-if="error" class="text-destructive flex flex-wrap items-center justify-center gap-2" role="alert">
                <span>没加载出来（{{ error }}）</span>
                <Button variant="link" class="p-0" @click="retry">重试</Button>
              </p>
              <Button v-else-if="next" variant="outline" class="w-full sm:w-auto" :disabled="loadingMore || loading" @click="load(true)">
                <Spinner v-if="loadingMore" />
                {{ loadingMore ? "正在加载…" : "加载更多" }}
              </Button>
            </div>
          </CardContent>
        </Card>
      </template>
    </main>

    <AppFooter />
  </div>
</template>

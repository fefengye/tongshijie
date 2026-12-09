<script setup lang="ts">
import type { DayState, PlanCalendar as PlanMonth } from "@eye/shared";
import { ChevronLeftIcon, ChevronRightIcon } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { messageOf } from "@/core/api";
import { daysInMonth, leadingBlanks, monthOf, shiftMonth } from "@/core/dates";
import { fetchCalendar } from "@/core/plans";
import { localDateOf } from "@/core/storage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import DayCell from "./DayCell.vue";
import { LEGEND, STATE_LABEL, monthText } from "./format";

interface Cell {
  blank: boolean;
  day: number;
  date: string;
  state: DayState;
}

/** 某个计划的月日历，可以翻月。initialMonth 是一开始显示的月份，不给就是本月 */
const props = defineProps<{ planId: string; initialMonth?: string }>();

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const today = localDateOf();
/** 正在看的月份。取数据的那一小会儿里，页面上显示的还是上一次取回来的 shown */
const month = ref(props.initialMonth ?? monthOf(today));
const shown = ref<PlanMonth | null>(null);
const loading = ref(false);
const error = ref("");
/** 没取到的月份，重试时再去看它 */
let failed: string | null = null;
let seq = 0;

async function load(): Promise<void> {
  const mine = ++seq;
  const target = month.value;
  loading.value = true;
  error.value = "";
  try {
    const cal = await fetchCalendar(props.planId, target);
    if (mine !== seq) return;
    shown.value = cal;
    failed = null;
  } catch (err) {
    if (mine !== seq) return;
    error.value = `${monthText(target)}的日历没加载出来（${messageOf(err)}）`;
    failed = target;
    // 退回正在显示的月份，翻月的按钮接着以它为准
    if (shown.value) month.value = shown.value.month;
  } finally {
    if (mine === seq) loading.value = false;
  }
}

function shift(delta: number): void {
  month.value = shiftMonth(month.value, delta);
  void load();
}

function retry(): void {
  if (failed) month.value = failed;
  void load();
}

/** 把一个月的日子按周切开，第一天前面补上空格 */
const weeks = computed<Cell[][]>(() => {
  const cal = shown.value;
  if (!cal) return [];
  const byDate = new Map(cal.days.map((d) => [d.date, d]));
  const cells: Cell[] = Array.from({ length: leadingBlanks(cal.month) }, () => ({ blank: true, day: 0, date: "", state: "out" }));
  for (let day = 1; day <= daysInMonth(cal.month); day++) {
    const date = `${cal.month}-${String(day).padStart(2, "0")}`;
    const info = byDate.get(date);
    cells.push({ blank: false, day, date, state: info?.state ?? "out" });
  }
  return Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => cells.slice(w * 7, w * 7 + 7));
});

const cellText = (cell: Cell): string => `${monthText(shown.value?.month ?? "")} ${cell.day} 日，${STATE_LABEL[cell.state]}`;

/** 标题跟着格子走：取新月份的那一小会儿，下面还是上个月的格子，标题也还是上个月 */
const titleMonth = computed(() => (loading.value && shown.value ? shown.value.month : month.value));

onMounted(load);

// 计划改了以后外面调它：练习日、每天几遍变了，这个月里哪些天要练也跟着变
defineExpose({ reload: load });
</script>

<template>
  <div class="min-w-0">
    <div class="flex items-center justify-between gap-2">
      <Button type="button" variant="ghost" size="icon-sm" aria-label="上个月" :disabled="loading" @click="shift(-1)">
        <ChevronLeftIcon />
      </Button>
      <span class="min-w-32 text-center font-semibold tabular-nums">{{ monthText(titleMonth) }}</span>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="下个月" :disabled="loading" @click="shift(1)">
        <ChevronRightIcon />
      </Button>
    </div>

    <p v-if="loading" class="sr-only" role="status">正在加载</p>

    <div v-if="shown" class="mt-4 grid grid-cols-7 gap-2" role="grid" aria-readonly="true" :aria-label="`${monthText(shown.month)}的日历`" :aria-busy="loading" :class="{ 'opacity-50': loading }">
      <div role="row" class="contents">
        <div v-for="w in WEEKDAYS" :key="w" role="columnheader" class="text-muted-foreground flex h-10 items-center justify-center">{{ w }}</div>
      </div>
      <div v-for="(week, wi) in weeks" :key="wi" role="row" class="contents">
        <template v-for="(cell, ci) in week" :key="ci">
          <span v-if="cell.blank" aria-hidden="true"></span>
          <DayCell v-else class="aspect-square" :state="cell.state" :today="cell.date === today" role="gridcell" :aria-label="cellText(cell)" :aria-current="cell.date === today ? 'date' : undefined" :title="cellText(cell)">{{ cell.day }}</DayCell>
        </template>
      </div>
    </div>
    <div v-else-if="loading" class="mt-4 grid grid-cols-7 gap-2" aria-hidden="true">
      <Skeleton v-for="i in 35" :key="i" class="aspect-square rounded-full" />
    </div>

    <p v-if="error" role="alert" class="text-muted-foreground mt-4">
      {{ error }}
      <Button type="button" variant="link" class="p-0" @click="retry">重试</Button>
    </p>

    <div v-if="shown" class="text-muted-foreground mt-4 flex flex-wrap gap-x-4 gap-y-2" aria-hidden="true">
      <span v-for="s in LEGEND" :key="s" class="inline-flex items-center gap-2">
        <DayCell :state="s" class="size-4" />
        {{ STATE_LABEL[s] }}
      </span>
    </div>
  </div>
</template>

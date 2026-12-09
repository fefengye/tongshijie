<script setup lang="ts">
import { DEFAULT_PLAN, type PlanInput, type PlanStep, type PlanView } from "@eye/shared";
import { toast } from "vue-sonner";
import { computed, onMounted, ref } from "vue";
import { messageOf } from "@/core/api";
import { monthOf } from "@/core/dates";
import { createPlan, endPlan, fetchHistory, pausePlan, resumePlan, updatePlan } from "@/core/plans";
import { findGame } from "@/games/registry";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogDescription, DialogHeader, DialogScrollContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useAction } from "@/composables/useAction";
import { todayCall } from "@/composables/todayCall";
import { usePlans } from "@/composables/usePlans";
import { dateText, endText, statusText, toInput, weekdayText } from "./format";
import PlanCalendar from "./PlanCalendar.vue";
import PlanCard from "./PlanCard.vue";
import PlanForm from "./PlanForm.vue";

document.title = "计划 · 眼睛练习";

const cur = usePlans();
const plan = computed(() => cur.value?.plan ?? null);
const call = computed(() => (cur.value ? todayCall(cur.value) : null));
/** 今天去练的那一步的地址 */
const playTo = computed(() => {
  const c = call.value;
  const current = cur.value;
  if (!c || !current || c.step === null) return null;
  const step = current.plan.steps[c.step];
  return step ? { path: `/play/${step.gameId}`, query: { plan: current.plan.id, step: String(c.step) } } : null;
});
const percent = computed(() => {
  const p = plan.value;
  return p?.totalTarget ? Math.min(100, Math.round((p.roundsDone / p.totalTarget) * 100)) : 0;
});
const progressText = computed(() => {
  const p = plan.value;
  return p?.totalTarget ? `${p.roundsDone} / ${p.totalTarget} 遍` : "";
});

// ---------- 历史 ----------

/** 已经结束的计划，新的在前。还没取到时是 null */
const history = ref<PlanView[] | null>(null);
const historyError = ref("");
let historySeq = 0;
async function loadHistory(): Promise<void> {
  const mine = ++historySeq;
  historyError.value = "";
  try {
    const list = await fetchHistory();
    if (mine === historySeq) history.value = list;
  } catch (err) {
    if (mine === historySeq) historyError.value = messageOf(err);
  }
}
onMounted(() => void loadHistory());

/** 没有进行中的计划时，最近结束的那个单独放在表单旁边，其余的排在下面 */
const last = computed(() => (plan.value ? null : (history.value?.[0] ?? null)));
const historyCards = computed(() => {
  const list = history.value ?? [];
  return last.value ? list.slice(1) : list;
});
const calendarMonthOf = (p: PlanView): string | undefined => (p.endsOn ? monthOf(p.endsOn) : undefined);
const eyebrowOf = (p: PlanView): string => `第 ${p.seq} 阶段 · ${endText(p)}`;

// ---------- 暂停、恢复、结束 ----------

const { busy: toggling, run: toggle } = useAction();
async function togglePause(): Promise<void> {
  const p = plan.value;
  if (!p) return;
  // 先记下现在的状态：成功以后它就变了
  const paused = p.status === "paused";
  if (await toggle(() => (paused ? resumePlan(p.id) : pausePlan(p.id)))) toast.success(paused ? "计划已恢复" : "计划已暂停");
}

// 结束以后这个计划的日历不再往后记，回不了头，先确认
const confirmingEnd = ref(false);
const { busy: ending, run: end } = useAction();
async function endCurrent(): Promise<void> {
  const p = plan.value;
  if (!p) return;
  if (!(await end(() => endPlan(p.id)))) return;
  confirmingEnd.value = false;
  toast.success("计划已结束");
  // 刚结束的这个就是「上一个计划」了。原来的历史先撤掉，免得一瞬间显示成上一个的上一个
  history.value = null;
  void loadHistory();
}

// ---------- 调整 ----------

const editing = ref(false);
const calendar = ref<InstanceType<typeof PlanCalendar> | null>(null);
async function savePlan(input: PlanInput): Promise<void> {
  const p = plan.value;
  if (!p) return;
  await updatePlan(p.id, input);
}
function saved(): void {
  editing.value = false;
  toast.success("已保存，改动从今天起生效");
  // 练习日、每天几遍改了，这个月里哪些天要练也跟着变
  void calendar.value?.reload();
}

// ---------- 开新的 ----------

const initialNew = computed<PlanInput>(() => {
  const previous = last.value;
  return previous ? toInput(previous) : DEFAULT_PLAN;
});
async function start(input: PlanInput): Promise<void> {
  await createPlan(input);
  toast.success("计划已开始");
}

const stepMinutes = (step: PlanStep): number | null => {
  const seconds = findGame(step.gameId)?.seconds;
  return seconds ? Math.ceil(seconds / 60) : null;
};
const roundMinutes = (steps: PlanStep[]): number => Math.ceil(steps.reduce((sum, s) => sum + (findGame(s.gameId)?.seconds ?? 0), 0) / 60);
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <AppHeader />
    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 py-10 sm:px-8">
      <h1 class="text-32 font-semibold tracking-tight">计划</h1>
      <p class="text-muted-foreground mt-2 max-w-3xl">自己排一份每天练什么，练了多少一目了然。改了只影响之后，过去的日子保持原样。</p>

      <div class="mt-10 flex flex-col gap-10">
        <!-- 进行中的计划 -->
        <template v-if="plan && call">
          <Card>
            <CardHeader class="gap-2">
              <CardDescription>第 {{ plan.seq }} 阶段 · {{ statusText(plan.status) }}</CardDescription>
              <h2 class="text-24 font-semibold tracking-tight">{{ plan.name }}</h2>
              <CardDescription>{{ dateText(plan.startsOn) }}开始 · 每天 {{ plan.perDay }} 遍 · {{ weekdayText(plan.weekdays) }}。</CardDescription>
            </CardHeader>
            <CardContent class="flex flex-col gap-6">
              <div class="bg-muted flex flex-col gap-2 rounded-lg p-2 sm:flex-row sm:items-center sm:justify-between">
                <p class="px-2 py-2">{{ call.note }}</p>
                <Button v-if="playTo" as-child>
                  <RouterLink :to="playTo">{{ call.label }}</RouterLink>
                </Button>
              </div>
              <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div v-if="plan.totalTarget" class="flex w-full max-w-xl flex-col gap-2">
                  <Progress :model-value="percent" class="h-2" aria-label="总目标的进度" :get-value-text="() => progressText" />
                  <p class="text-muted-foreground">
                    <span class="text-foreground text-24 font-semibold tabular-nums">{{ plan.roundsDone }}</span> / {{ plan.totalTarget }} 遍
                  </p>
                </div>
                <p v-else class="text-muted-foreground">
                  已累计完成 <span class="text-foreground text-24 font-semibold tabular-nums">{{ plan.roundsDone }}</span> 遍
                </p>
                <div class="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                  <Button type="button" variant="outline" :disabled="toggling" @click="togglePause">{{ toggling ? "请稍候…" : plan.status === "paused" ? "恢复计划" : "暂停" }}</Button>
                  <AlertDialog v-model:open="confirmingEnd">
                    <AlertDialogTrigger as-child>
                      <Button type="button" variant="destructive">结束计划</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>结束这个计划？</AlertDialogTitle>
                        <AlertDialogDescription>结束后这个计划的日历不再往后记，之后可以开一个新的。</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <Button type="button" variant="destructive" :disabled="ending" @click="endCurrent">{{ ending ? "请稍候…" : "结束计划" }}</Button>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </CardContent>
          </Card>

          <div class="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <Card>
              <CardHeader>
                <CardTitle>安排</CardTitle>
                <CardDescription>每天 {{ plan.perDay }} 遍，一遍约 {{ roundMinutes(plan.steps) }} 分钟。</CardDescription>
              </CardHeader>
              <CardContent class="flex-1">
                <ol class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
                  <li v-for="(s, i) in plan.steps" :key="i" class="bg-muted flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-4 py-2">
                    <span class="border-input text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-full border tabular-nums" aria-hidden="true">{{ i + 1 }}</span>
                    <span class="font-medium">{{ findGame(s.gameId)?.name ?? s.gameId }}</span>
                    <Badge v-if="s.load" variant="info">集合负荷 +{{ s.load }}Δ</Badge>
                    <span v-if="stepMinutes(s)" class="text-muted-foreground ml-auto">约 {{ stepMinutes(s) }} 分钟</span>
                  </li>
                </ol>
              </CardContent>
              <CardFooter class="flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p class="text-muted-foreground">步骤、每天几遍、练习日随时可以改，改了只从今天起生效。</p>
                <Dialog v-model:open="editing">
                  <DialogTrigger as-child>
                    <Button type="button" variant="outline" class="shrink-0">调整计划</Button>
                  </DialogTrigger>
                  <!-- 表单比窗口高时，弹窗不超出窗口：中间的表单滚动，底下的按钮一直在 -->
                  <DialogScrollContent class="flex max-h-[calc(100dvh-4rem)] flex-col gap-0 sm:max-w-4xl">
                    <DialogHeader class="pb-4">
                      <DialogTitle>调整计划</DialogTitle>
                      <DialogDescription>步骤、每天几遍、练习日改了只从今天起生效，过去的日子按当时的安排显示。</DialogDescription>
                    </DialogHeader>
                    <PlanForm :initial="toInput(plan)" submit-label="保存修改" :save="savePlan" scrolled @saved="saved">
                      <template #footer="{ busy }">
                        <Button type="button" variant="outline" :disabled="busy" @click="editing = false">取消</Button>
                        <Button type="submit" :disabled="busy">{{ busy ? "请稍候…" : "保存修改" }}</Button>
                      </template>
                    </PlanForm>
                  </DialogScrollContent>
                </Dialog>
              </CardFooter>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>日历</CardTitle>
                <CardDescription>一圈一天。蓝色是练过的，虚线圈是该练没练的。</CardDescription>
              </CardHeader>
              <CardContent>
                <PlanCalendar ref="calendar" :plan-id="plan.id" />
              </CardContent>
            </Card>
          </div>

          <section v-if="historyError || historyCards.length" class="flex flex-col gap-4" aria-labelledby="plan-history">
            <h2 id="plan-history" class="text-24 font-semibold tracking-tight">历史计划</h2>
            <p v-if="historyError" role="alert" class="text-muted-foreground">
              历史计划没加载出来（{{ historyError }}）
              <Button type="button" variant="link" class="p-0" @click="loadHistory">重试</Button>
            </p>
            <div v-else class="grid items-start gap-6 [grid-template-columns:repeat(auto-fill,minmax(20rem,1fr))]">
              <PlanCard v-for="p in historyCards" :key="p.id" :plan="p" :eyebrow="eyebrowOf(p)" :calendar-month="calendarMonthOf(p)" />
            </div>
          </section>
        </template>

        <!-- 没有进行中的计划：先看一眼上一个，再开新的 -->
        <template v-else>
          <p v-if="historyError" role="alert" class="text-muted-foreground">
            历史计划没加载出来（{{ historyError }}），不影响开新的。
            <Button type="button" variant="link" class="p-0" @click="loadHistory">重试</Button>
          </p>
          <div v-if="!history && !historyError" class="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" aria-busy="true" aria-hidden="true">
            <Skeleton class="h-64 rounded-xl" />
            <Skeleton class="h-96 rounded-xl" />
          </div>
          <div v-else class="grid items-start gap-6" :class="last ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : 'max-w-4xl'">
            <PlanCard v-if="last" :plan="last" :eyebrow="`上一个计划 · 第 ${last.seq} 阶段 · ${endText(last)}`" :calendar-month="calendarMonthOf(last)" />
            <Card>
              <CardHeader>
                <CardTitle>{{ last ? "开始新的计划" : "制定训练计划" }}</CardTitle>
                <CardDescription>{{ last ? "下面已经填好上一个计划的内容，改一改就能开始。" : "排一份每天练什么。以后随时可以改，改了只影响之后。" }}</CardDescription>
              </CardHeader>
              <CardContent>
                <PlanForm :initial="initialNew" :submit-label="last ? '开始新的计划' : '开始计划'" :save="start" />
              </CardContent>
            </Card>
          </div>
          <section v-if="historyCards.length" class="flex flex-col gap-4" aria-labelledby="plan-history">
            <h2 id="plan-history" class="text-24 font-semibold tracking-tight">历史计划</h2>
            <div class="grid items-start gap-6 [grid-template-columns:repeat(auto-fill,minmax(20rem,1fr))]">
              <PlanCard v-for="p in historyCards" :key="p.id" :plan="p" :eyebrow="eyebrowOf(p)" :calendar-month="calendarMonthOf(p)" />
            </div>
          </section>
        </template>
      </div>
    </main>
    <AppFooter />
  </div>
</template>

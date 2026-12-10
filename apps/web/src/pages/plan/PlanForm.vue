<script setup lang="ts">
import type { Category } from "@/games/types";
import type { PlanInput, PlanStep } from "@eye/shared";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "@lucide/vue";
import { computed, ref, useId } from "vue";
import { phoriaOf } from "@/core/phoria";
import { byDifficulty } from "@/games/catalog";
import { GAMES, findGame } from "@/games/registry";
import { CATEGORIES, DIFFICULTY_NAMES } from "@/games/types";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { useAction } from "@/composables/useAction";
import { useMe } from "@/composables/useMe";
import { LOAD_OPTIONS, NO_LOAD, PER_DAY_OPTIONS } from "./format";
import { FIELDS, readPlanForm } from "./formValue";

/** 一份计划的编辑表单：名字、步骤、每天几遍、练习日、总目标。提交交给 save，成功了发 saved。
 *  底下的按钮由 footer 插槽给（拿得到 busy），不给就只有一个提交按钮。
 *  scrolled：放在可滚动的弹窗里。表单这一块自己滚动，底下的按钮始终留在弹窗里看得见的地方 */
const props = defineProps<{ initial: PlanInput; submitLabel: string; save: (input: PlanInput) => Promise<void>; scrolled?: boolean }>();
const emit = defineEmits<{ saved: [] }>();
defineSlots<{ footer?(props: { busy: boolean }): unknown }>();

const CATEGORY_LABEL: Record<Category, string> = { simultaneous: "同时视", fusion: "双眼融合", stereo: "立体视" };
/** 挑游戏的下拉按类别分组，组里入门的在前，名字后面跟着难度标记 */
const GAME_GROUPS = CATEGORIES.map((c) => ({ id: c.id, label: c.name, games: byDifficulty(GAMES.filter((g) => g.category === c.id)) }));
const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const MAX_STEPS = 20;
// 周一起始：下标 0 是周一，而练习日用 0 表示周日
const weekdayOf = (i: number) => (i + 1) % 7;

const uid = useId();
const name = ref(props.initial.name);
const steps = ref<PlanStep[]>(props.initial.steps.map((s) => ({ ...s })));
const perDay = ref(props.initial.perDay);
const weekdays = ref<number[]>([...props.initial.weekdays]);
// 总目标是输入框里的原文：空的表示没有期限
const total = ref(props.initial.totalTarget === null ? "" : String(props.initial.totalTarget));
const errors = ref<Record<string, string>>({});
const { busy, run } = useAction(errors, FIELDS);

// 内隐斜不加集合负荷：哪一步都不能预设，原来预设过的在保存时会被去掉
const noLoad = phoriaOf(useMe().value) === "eso";
const dropping = computed(() => noLoad && steps.value.some((s) => s.load));

const rows = computed(() =>
  steps.value.map((step) => {
    const game = findGame(step.gameId);
    return {
      step,
      game,
      // 只有带「集合负荷」选项的游戏才能预设负荷
      canLoad: !noLoad && !!game?.options?.some((o) => o.key === "load"),
      load: step.load ? String(step.load) : NO_LOAD,
    };
  }),
);
const minutes = computed(() => steps.value.reduce((sum, s) => sum + (findGame(s.gameId)?.seconds ?? 0), 0) * perDay.value);
const summary = computed(() => `${steps.value.length} 个步骤，每天 ${perDay.value} 遍，约 ${Math.ceil(minutes.value / 60)} 分钟`);

function pickGame(step: PlanStep, gameId: string): void {
  step.gameId = gameId;
  // 换了游戏，原来预设的负荷不再算数
  delete step.load;
}

function setLoad(step: PlanStep, value: string): void {
  const load = Number(value);
  if (load > 0) step.load = load;
  else delete step.load;
}

function move(from: number, to: number): void {
  const list = steps.value;
  [list[from], list[to]] = [list[to], list[from]];
}

const perDayValue = computed({
  get: () => String(perDay.value),
  set: (value: string) => {
    perDay.value = Number(value);
  },
});

const weekdayValues = computed({
  get: () => weekdays.value.map(String),
  set: (values: string[]) => {
    weekdays.value = values.map(Number).sort((a, b) => a - b);
  },
});

async function submit(): Promise<void> {
    const read = readPlanForm({
      name: name.value,
      steps: noLoad ? steps.value.map(({ gameId }) => ({ gameId })) : steps.value,
      perDay: perDay.value,
      weekdays: weekdays.value,
      totalTarget: total.value,
    });
  errors.value = read.errors;
  const input = read.input;
  if (!input) return;
  if (await run(() => props.save(input))) emit("saved");
}
</script>

<template>
  <form class="flex min-h-0 flex-1 flex-col" novalidate @submit.prevent="submit">
    <FieldGroup class="gap-6" :class="cn(scrolled && '-mx-6 w-auto min-h-0 flex-1 overflow-y-auto px-6 pb-2')">
      <Field :data-invalid="!!errors.name">
        <FieldLabel :for="`${uid}-name`">计划名称</FieldLabel>
        <Input :id="`${uid}-name`" v-model="name" maxlength="30" placeholder="比如：日常流程" autocomplete="off" class="max-w-xl" :aria-invalid="!!errors.name" />
        <FieldError v-if="errors.name">{{ errors.name }}</FieldError>
      </Field>

      <FieldSet :data-invalid="!!errors.steps">
        <FieldLegend>每天练什么</FieldLegend>
        <ol class="flex flex-col gap-2">
          <li v-for="(row, i) in rows" :key="i" class="bg-muted flex flex-wrap items-center gap-2 rounded-lg p-2">
            <span class="bg-card flex size-10 shrink-0 items-center justify-center rounded-full font-semibold tabular-nums" aria-hidden="true">{{ i + 1 }}</span>
            <!-- 窄屏上先占满一行（basis-56），负荷和上移下移换到下一行；宽屏上再去分剩下的宽度 -->
            <div class="flex min-w-0 flex-1 basis-56 flex-col gap-1 sm:basis-0">
              <Select :model-value="row.step.gameId" @update:model-value="(id) => pickGame(row.step, String(id))">
                <SelectTrigger class="w-full" :aria-label="`第 ${i + 1} 步的游戏`">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup v-for="group in GAME_GROUPS" :key="group.id">
                    <SelectLabel>{{ group.label }}</SelectLabel>
                    <SelectItem v-for="g in group.games" :key="g.id" :value="g.id">{{ g.name }} · {{ DIFFICULTY_NAMES[g.difficulty] }}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <span v-if="row.game" class="text-muted-foreground px-3">{{ CATEGORY_LABEL[row.game.category] }} · 约 {{ Math.round(row.game.seconds / 60) }} 分钟</span>
            </div>
            <Select v-if="row.canLoad" :model-value="row.load" @update:model-value="(v) => setLoad(row.step, String(v))">
              <SelectTrigger class="w-40" :aria-label="`第 ${i + 1} 步的集合负荷`">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem v-for="o in LOAD_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <div class="ml-auto flex gap-1">
              <Button type="button" variant="ghost" size="icon-sm" :disabled="i === 0" aria-label="上移" @click="move(i, i - 1)"><ArrowUpIcon /></Button>
              <Button type="button" variant="ghost" size="icon-sm" :disabled="i === steps.length - 1" aria-label="下移" @click="move(i, i + 1)"><ArrowDownIcon /></Button>
              <Button type="button" variant="ghost" size="icon-sm" :disabled="steps.length === 1" aria-label="去掉这一步" @click="steps.splice(i, 1)"><XIcon /></Button>
            </div>
          </li>
        </ol>
        <FieldDescription v-if="dropping">内隐斜不加集合负荷：这里不能预设，原来预设过的在保存时会被去掉。</FieldDescription>
        <Button type="button" variant="outline" class="self-start" :disabled="steps.length >= MAX_STEPS" @click="steps.push({ gameId: GAMES[0].id })">
          <PlusIcon data-icon="inline-start" />
          添加一步
        </Button>
        <FieldDescription>{{ summary }}</FieldDescription>
        <FieldError v-if="errors.steps">{{ errors.steps }}</FieldError>
      </FieldSet>

      <FieldGroup class="gap-6 sm:grid sm:grid-cols-2">
        <Field :data-invalid="!!errors.perDay">
          <FieldLabel :for="`${uid}-per-day`">每天几遍</FieldLabel>
          <Select v-model="perDayValue">
            <SelectTrigger :id="`${uid}-per-day`" class="w-full" :aria-invalid="!!errors.perDay">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="o in PER_DAY_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldError v-if="errors.perDay">{{ errors.perDay }}</FieldError>
        </Field>
        <Field :data-invalid="!!errors.totalTarget">
          <FieldLabel :for="`${uid}-total`">总目标（遍）</FieldLabel>
          <!-- 数字输入框交回来的是数字，这里统一存成文本，交给 readPlanForm 检查 -->
          <Input :id="`${uid}-total`" :model-value="total" type="number" min="1" max="1000" placeholder="无期限" class="w-full" :aria-invalid="!!errors.totalTarget" @update:model-value="(v) => (total = String(v ?? ''))" />
          <FieldDescription v-if="!errors.totalTarget">累计完成这么多遍后计划自动结束。</FieldDescription>
          <FieldError v-else>{{ errors.totalTarget }}</FieldError>
        </Field>
      </FieldGroup>

      <Field :data-invalid="!!errors.weekdays">
        <FieldLabel>每周练哪几天</FieldLabel>
        <ToggleGroup v-model="weekdayValues" type="multiple" variant="outline" :spacing="1" aria-label="每周练哪几天" class="w-full">
          <ToggleGroupItem v-for="(label, i) in WEEKDAYS" :key="label" :value="String(weekdayOf(i))" class="min-w-0 flex-1 px-0 sm:min-w-10 sm:flex-none sm:px-4">{{ label }}</ToggleGroupItem>
        </ToggleGroup>
        <FieldError v-if="errors.weekdays">{{ errors.weekdays }}</FieldError>
      </Field>
    </FieldGroup>

    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" :class="cn(scrolled && 'mt-4 border-t pt-4')">
      <slot name="footer" :busy="busy">
        <Button type="submit" :disabled="busy">{{ busy ? "请稍候…" : submitLabel }}</Button>
      </slot>
    </div>
  </form>
</template>

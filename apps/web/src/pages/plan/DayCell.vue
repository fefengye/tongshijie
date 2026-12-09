<script setup lang="ts">
import type { DayState } from "@eye/shared";
import { cn } from "@/lib/utils";

const props = defineProps<{ state: DayState; today?: boolean }>();

// 日历里每种状态的格子：完成是实心蓝，部分完成左半边是蓝、右半边是淡蓝，没练是虚线圈，
// 还没到的练习日是实线圈；休息日和不在这个计划里的日子只是浅色的数字
const LOOK: Record<DayState, string> = {
  full: "bg-primary text-primary-foreground font-semibold",
  partial: "bg-primary/25 text-foreground font-semibold",
  missed: "border-2 border-dashed border-faint",
  rest: "text-faint",
  upcoming: "border border-input text-foreground",
  out: "text-faint",
};
</script>

<template>
  <span
    :class="
      cn(
        'relative flex items-center justify-center overflow-hidden rounded-full tabular-nums',
        LOOK[props.state],
        props.today && 'ring-2 ring-offset-2 ring-foreground ring-offset-card',
      )
    "
  >
    <span v-if="props.state === 'partial'" class="absolute inset-y-0 left-0 w-1/2 bg-primary" aria-hidden="true"></span>
    <span class="relative"><slot /></span>
  </span>
</template>

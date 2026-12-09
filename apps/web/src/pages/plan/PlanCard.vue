<script setup lang="ts">
import type { PlanView } from "@eye/shared";
import { ChevronDownIcon } from "@lucide/vue";
import { ref } from "vue";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { rangeText, stepsText } from "./format";
import PlanCalendar from "./PlanCalendar.vue";

/** 一个已经结束的计划：它的概况，加上展开才取的日历。calendarMonth 是日历一开始显示的月份 */
defineProps<{ plan: PlanView; eyebrow: string; calendarMonth?: string }>();

// 第一次展开才放日历进去（放进去就取数据）。收起来不撤掉，再展开还在刚才看的那个月
const opened = ref(false);
</script>

<template>
  <Card>
    <CardHeader>
      <CardDescription>{{ eyebrow }}</CardDescription>
      <CardTitle>{{ plan.name }}</CardTitle>
    </CardHeader>
    <CardContent class="flex flex-col gap-2">
      <p class="text-muted-foreground">{{ rangeText(plan.startsOn, plan.endsOn) }} · 共完成 {{ plan.roundsDone }} 遍</p>
      <p class="text-muted-foreground">{{ stepsText(plan.steps) }}</p>
      <Collapsible v-model:open="opened" :unmount-on-hide="false" class="mt-2">
        <CollapsibleTrigger as-child>
          <Button type="button" variant="ghost" class="-ml-4 group">
            看它的日历
            <ChevronDownIcon data-icon="inline-end" class="transition-transform group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent class="pt-2">
          <PlanCalendar v-if="opened" :plan-id="plan.id" :initial-month="calendarMonth" />
        </CollapsibleContent>
      </Collapsible>
    </CardContent>
  </Card>
</template>

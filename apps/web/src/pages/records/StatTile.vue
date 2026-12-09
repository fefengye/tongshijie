<script setup lang="ts">
// 顶上的一个数：名称，加带单位的数值
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

defineProps<{ label: string; value: string; unit: string }>();
</script>

<template>
  <Card class="gap-2 py-5">
    <CardHeader>
      <CardDescription>{{ label }}</CardDescription>
    </CardHeader>
    <CardContent>
      <!-- 窄屏时单位放不下会折到下一行 -->
      <p class="flex flex-wrap items-baseline gap-x-1 gap-y-1">
        <span class="text-40 leading-none font-semibold tabular-nums">{{ value }}</span>
        <span class="text-muted-foreground">{{ unit }}</span>
      </p>
    </CardContent>
  </Card>
</template>

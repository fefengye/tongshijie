<script setup lang="ts">
// 上游写死了 role="alert"，读屏软件会当成紧急消息打断着念。这里不写死，由用它的地方按情况给（提示一般用 status）
import type { HTMLAttributes } from 'vue'
import type { AlertVariants } from '.'
import { cn } from 'cn'
import { alertVariants } from '.'

const props = defineProps<{
  class?: HTMLAttributes['class']
  variant?: AlertVariants['variant']
}>()
</script>

<template>
  <div
    data-slot="alert"
    :class="cn(alertVariants({ variant }), props.class)"
  >
    <slot />
  </div>
</template>

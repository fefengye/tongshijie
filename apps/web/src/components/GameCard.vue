<script setup lang="ts">
import type { GameDef } from "@/games/types";
import { computed } from "vue";
import { fmtMinutes } from "@/core/format";
import { phoriaOf } from "@/core/phoria";
import { bestOf } from "@/core/stats";
import { DIFFICULTY_NAMES } from "@/games/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useMe } from "@/composables/useMe";
import { useStats } from "@/composables/useStats";
import GameThumb from "./GameThumb.vue";

/** 一张游戏卡片，训练游戏页和首页共用：顶上是游戏自己画的预览图，下面是名字、难度标记、说明、时长。
 *  featured 是每一段的第一张：大卡片，横幅大图，多一句训练提示。
 *  wide：三列时最后一张横向占两格，把最后一行补满。
 *  go 是右下角入口上的字。plain 给首页用：不显示最好成绩和训练提示，那些是账号里的数据 */
const props = withDefaults(defineProps<{ game: GameDef; featured?: boolean; wide?: boolean; plain?: boolean; go?: string }>(), { go: "开始 →" });
const all = useStats();
const user = useMe();
const best = computed(() => (props.plain || !props.game.best ? null : bestOf(all.value, props.game.id, props.game.best.key, props.game.best.dir)));
/** 训练提示按隐斜类型分开写，这里取这个人那一句 */
const tip = computed(() => props.game.tip?.[phoriaOf(user.value)]);
</script>

<template>
  <article :class="cn('bg-card ring-foreground/10 rounded-xl ring-1 transition duration-200 hover:-translate-y-0.5 hover:shadow-float', featured && 'md:col-span-2 2xl:row-span-2', wide && '2xl:col-span-2')">
    <RouterLink :to="{ path: `/play/${game.id}` }" :class="cn('group flex h-full flex-1 flex-col overflow-hidden rounded-xl lg:flex-row', featured && 'lg:flex-col')">
      <!-- 预览图是红蓝画面，自己带黑底。窄屏横着铺满；1024 起左边一条黑底栏，竖版预览图摆在正中不裁切；大卡片始终是铺满的横幅 -->
      <div :class="cn('bg-black relative aspect-[16/10] w-full shrink-0 leading-none lg:aspect-auto lg:w-20 lg:self-stretch', featured && 'lg:aspect-[16/7] lg:max-h-80 lg:w-full')">
        <GameThumb :game="game" :featured="featured" :class="cn('absolute inset-0 size-full object-cover', featured ? 'lg:h-full' : 'lg:m-auto lg:h-auto lg:object-contain')" />
      </div>
      <div :class="cn('flex min-w-0 flex-1 flex-col p-4', featured && 'lg:flex-row lg:items-stretch lg:gap-4 lg:p-6')">
        <div :class="cn('flex flex-col', featured && 'lg:flex-none lg:basis-60')">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-24 font-semibold tracking-tight transition-colors group-hover:text-primary">{{ game.name }}</h3>
            <Badge variant="outline">{{ DIFFICULTY_NAMES[game.difficulty] }}</Badge>
            <Badge v-if="game.classic" variant="secondary">经典</Badge>
          </div>
        </div>
        <div class="mb-2 flex min-h-0 flex-1 flex-col">
          <p class="text-muted-foreground mt-1 line-clamp-3">{{ game.blurb }}</p>
          <p v-if="featured && tip && !plain" class="text-muted-foreground mt-3 border-l-2 pl-3">{{ tip }}</p>
          <p v-if="best !== null && game.best" class="text-muted-foreground mt-2 tabular-nums">{{ game.best.label }} <b class="text-primary ml-1 font-semibold">{{ game.best.format(best) }}</b></p>
        </div>
        <div :class="cn('text-muted-foreground mt-auto flex flex-wrap items-center justify-between gap-x-3 border-t pt-3 tabular-nums whitespace-nowrap', featured && 'lg:flex-none lg:flex-col lg:flex-nowrap lg:items-end lg:border-0 lg:pt-0')">
          <span>约 {{ fmtMinutes(game.seconds) }}</span>
          <span class="text-primary font-semibold">{{ go }}</span>
        </div>
      </div>
    </RouterLink>
  </article>
</template>

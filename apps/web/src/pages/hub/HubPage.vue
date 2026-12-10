<script setup lang="ts">
import { useMediaQuery } from "@vueuse/core";
import { computed } from "vue";
import { fmtAmount, fmtArcsec } from "@/core/format";
import { loadSettings } from "@/core/settings";
import { bestStereo, lastRange } from "@/core/stats";
import { GAMES } from "@/games/registry";
import { CATEGORIES, type Category } from "@/games/types";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import Mascot from "@/components/Mascot.vue";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { todayCall } from "@/composables/todayCall";
import { usePlans } from "@/composables/usePlans";
import { useStats } from "@/composables/useStats";
import HubNotices from "./HubNotices.vue";
import TodayCard from "./TodayCard.vue";

document.title = "眼睛练习 · 三级视训练";

const STEREO_GAMES = ["near-balls", "hidden-e", "ring-depth"];

const settings = loadSettings();
const all = useStats();
const cur = usePlans();
const call = computed(() => (cur.value ? todayCall(cur.value) : null));
/** 现在的水平：清晰单视的范围和立体视锐 */
const range = computed(() => lastRange(all.value));
const stereo = computed(() => bestStereo(all.value, STEREO_GAMES));

// 屏幕不够高时「今天」卡片里的演示图不显示，首屏才放得下
const shortScreen = useMediaQuery("(max-height: 884px) and (min-width: 80rem)");

/** 下面三块入口各通向几个游戏。游戏卡片本身在训练游戏页里 */
const countOf = (id: Category): number => GAMES.filter((g) => g.category === id).length;
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <AppHeader />
    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 sm:px-8">
      <!-- 提示条和首屏一起占满一屏（去掉顶栏和上下留白）：有提示条时首屏只占剩下的高度，不会被挤到折叠线以下 -->
      <div class="flex flex-col xl:min-h-[calc(100dvh-9rem)]">
        <HubNotices />

        <!-- 首屏：左边标题和按钮，右边「今天」；1280 以前上下排 -->
        <section class="flex flex-1 flex-col gap-8 pt-2 xl:grid xl:grid-cols-[minmax(0,1fr)_36rem] xl:items-center xl:gap-12 2xl:gap-20" aria-labelledby="hub-title">
          <div class="flex flex-col">
            <!-- 吉祥物站在标题旁边；手机上标题要占满一行，吉祥物排在标题上面 -->
            <div class="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
              <Mascot :size="128" class="motion-safe:animate-float max-sm:size-10" />
              <div>
                <p class="text-primary mb-2">三级视功能 · 自助训练</p>
                <h1 id="hub-title" class="text-40 font-semibold tracking-tight lg:text-56">两只眼睛，<br />一起看清楚。</h1>
              </div>
            </div>
            <p class="text-muted-foreground mt-3 max-w-3xl lg:text-24">
              戴上红蓝眼镜，从同时视、双眼融合练到立体视，每天十来分钟。{{ settings.ready ? "" : "第一次用，先花一分钟完成「我的」里的本机设置。" }}
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <Button size="lg" as-child>
                <RouterLink :to="call ? call.startTo : '/plan'">{{ call ? call.startLabel : "制定训练计划" }}</RouterLink>
              </Button>
              <Button size="lg" variant="outline" as-child>
                <RouterLink :to="settings.ready ? '/guide' : '/account/device'">{{ settings.ready ? "怎么练" : "先去准备" }}</RouterLink>
              </Button>
            </div>
            <Separator class="mt-5" />
            <dl class="mt-4 flex flex-wrap gap-x-8 gap-y-2">
              <div>
                <dt class="text-muted-foreground">清晰单视范围</dt>
                <dd class="text-24 font-semibold tabular-nums">{{ range ? `散开 ${fmtAmount(range.bi, 0)} ～ 集合 ${fmtAmount(range.bo, 0)}` : "还没测过" }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">立体视锐</dt>
                <dd class="text-24 font-semibold tabular-nums">{{ stereo !== null ? fmtArcsec(stereo) : "还没测过" }}</dd>
              </div>
            </dl>
          </div>
          <TodayCard class="mx-auto w-full max-w-xl xl:max-w-none" :demo="!shortScreen" />
        </section>
      </div>

      <!-- 挑训练的类别：三块入口通到训练游戏页，到了那里已经按这一类筛好。游戏卡片都在那一页 -->
      <section class="mt-16" aria-labelledby="hub-games">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <h2 id="hub-games" class="text-24 font-semibold tracking-tight">今天想练哪一类</h2>
          <RouterLink to="/play" class="text-primary text-sm font-semibold hover:underline">全部游戏 →</RouterLink>
        </div>
        <div class="mt-6 grid gap-4 md:grid-cols-3">
          <RouterLink
            v-for="c in CATEGORIES"
            :key="c.id"
            :to="{ path: '/play', query: { cat: c.id } }"
            class="bg-card ring-foreground/10 group hover:shadow-float flex flex-col rounded-xl p-6 ring-1 transition duration-200 hover:-translate-y-0.5"
          >
            <span class="text-24 font-semibold tracking-tight transition-colors group-hover:text-primary">{{ c.name }}</span>
            <span class="text-muted-foreground mt-1">{{ c.line }}</span>
            <span class="text-primary mt-4 text-sm font-semibold">{{ countOf(c.id) }} 个游戏 →</span>
          </RouterLink>
        </div>
      </section>
    </main>
    <AppFooter about />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { authOptions } from "@/core/auth";
import { GAMES } from "@/games/registry";
import { CATEGORY_NAMES } from "@/games/types";
import AppFooter, { DISCLAIMER } from "@/components/AppFooter.vue";
import GameCard from "@/components/GameCard.vue";
import HeroDemo from "@/components/HeroDemo.vue";
import Mascot from "@/components/Mascot.vue";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";
import { useMe } from "@/composables/useMe";
import { GUIDE_FAQ } from "@/pages/guide/content";
import { byCategory } from "@/games/catalog";
import HomeActions from "./HomeActions.vue";
import HomeHeader from "./HomeHeader.vue";
import HomeSection from "./HomeSection.vue";
import { FACTS, FIRST_FAQ, NEEDS, STEPS, WHY } from "./content";

document.title = "眼睛练习 · 在家做的三级视功能训练";

const user = useMe();

// 注册按钮的文字跟着服务端的注册模式走，还没取到之前按开放注册显示
const invite = ref(false);
if (!user.value) {
  authOptions()
    .then((o) => (invite.value = o.registration === "invite"))
    .catch(() => {
      // 取不到注册模式时，按钮就按默认的文字显示
    });
}

/** 哈希已经被路由占用，页内跳转不能写成 #id，只能自己滚过去。系统设置减少动效时不做平滑滚动 */
function jump(id: string): void {
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
}

/** 小图标在 public/icons/ 下，地址跟着部署的目录走。只是装饰 */
const iconUrl = (file: string): string => `${import.meta.env.BASE_URL}icons/${file}`;

/** 每一类在首页最多摆这么多，其余的到训练游戏页里看 */
const SHOWN = 4;
/** 游戏按三个类别排，每一类里入门的在前。没登录的人点了卡片，路由会先带去登录，登录后回到这个游戏，所以卡片直接链到游戏 */
const sections = byCategory(GAMES, "all", "").map((s) => ({ ...s, games: s.games.slice(0, SHOWN), more: s.games.length - SHOWN }));
/** 第一次来的人会问的排在前面，后面是使用指南里的那几条 */
const FAQ = [...FIRST_FAQ, ...GUIDE_FAQ];
const num = (i: number): string => String(i + 1).padStart(2, "0");
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <HomeHeader :invite="invite" :jump="jump" />

    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 sm:px-8">
      <!-- 首屏：1280 起占满顶栏以下的一屏，左边标题和按钮，右边彩色吉祥物加红蓝演示图；更窄时上下排 -->
      <section class="flex flex-col gap-8 pt-2 xl:min-h-[calc(100dvh-9rem)] xl:grid xl:grid-cols-[minmax(0,1fr)_30rem] xl:items-center 2xl:gap-24" aria-labelledby="home-title">
        <div class="flex flex-col">
          <p class="text-primary mb-2">三级视功能 · 在家自助训练</p>
          <h1 id="home-title" class="text-40 leading-tight font-semibold tracking-tight lg:text-64">两只眼睛，<br />一起看清楚。</h1>
          <p class="text-muted-foreground mt-3 max-w-[34em] lg:text-24">戴上一副红蓝眼镜，画面会分别交给两只眼睛。每天十几分钟，从同时视、双眼融合练到立体视。</p>
          <HomeActions :invite="invite" />
        </div>
        <div class="bg-card ring-foreground/10 mx-auto w-full max-w-xl overflow-hidden rounded-xl ring-1 xl:max-w-none">
          <div class="grid place-items-center pt-6 pb-2">
            <Mascot :size="160" class="motion-safe:animate-float max-sm:size-10" />
          </div>
          <div class="bg-black">
            <HeroDemo />
            <p class="text-inverse-muted px-4 py-2 text-center">戴上眼镜看：老虎会在笼子里外移动</p>
          </div>
        </div>
      </section>

      <!-- 首屏下面的一行三格要点 -->
      <dl class="bg-card ring-foreground/10 divide-border mt-6 grid divide-y rounded-xl ring-1 md:mt-8 md:grid-cols-3 md:divide-x md:divide-y-0">
        <div v-for="[title, note] in FACTS" :key="title" class="p-5 md:px-8 md:py-6">
          <dt class="text-24 font-semibold">{{ title }}</dt>
          <dd class="text-muted-foreground mt-1">{{ note }}</dd>
        </div>
      </dl>

      <HomeSection eyebrow="为什么做成游戏" title="训练难在每天坚持，游戏让坚持容易一点。">
        <div class="mt-8 grid gap-x-20 gap-y-6 md:grid-cols-2">
          <p v-for="text in WHY" :key="text.slice(0, 10)" class="text-24 leading-relaxed">{{ text }}</p>
        </div>
      </HomeSection>

      <HomeSection id="home-how" eyebrow="怎么练" title="先花十分钟准备好，之后每天练一次。">
        <ol class="mt-8 grid list-none gap-x-8 gap-y-10 p-0 md:grid-cols-3">
          <li v-for="([title, text], i) in STEPS" :key="title">
            <span class="text-primary block font-semibold tabular-nums" aria-hidden="true">{{ num(i) }}</span>
            <h3 class="mt-2 text-24 font-semibold">{{ title }}</h3>
            <p class="text-muted-foreground mt-2">{{ text }}</p>
          </li>
        </ol>
      </HomeSection>

      <HomeSection id="home-games" eyebrow="训练游戏" :title="`${GAMES.length} 个游戏，从${CATEGORY_NAMES.simultaneous}练到${CATEGORY_NAMES.stereo}。`">
        <p class="text-muted-foreground mt-4 max-w-3xl">红蓝眼镜把画面分开交给两只眼，一只看红色，另一只看青色。卡片的预览图是游戏的真实画面，戴上眼镜就能看出效果。</p>
        <section v-for="s in sections" :key="s.id" class="mt-16 flex flex-col gap-6" :aria-labelledby="`home-cat-${s.id}`">
          <header>
            <h3 :id="`home-cat-${s.id}`" class="text-24 font-semibold tracking-tight">{{ s.name }}</h3>
            <p class="text-muted-foreground mt-1">{{ s.line }}</p>
          </header>
          <div class="grid gap-4 md:grid-cols-2 2xl:grid-flow-dense 2xl:grid-cols-3 2xl:gap-6">
            <GameCard v-for="(g, i) in s.games" :key="g.id" :game="g" :featured="i === 0" plain :go="user ? '开始 →' : '登录后开始 →'" />
          </div>
          <!-- 这一类只摆前几个：剩下的在训练游戏页里，没登录的先去登录 -->
          <RouterLink v-if="s.more > 0" :to="user ? { path: '/play', query: { cat: s.id } } : '/play'" class="text-muted-foreground text-sm transition-colors hover:text-foreground">
            还有 {{ s.more }} 个{{ user ? "" : "，登录后都能练" }} →
          </RouterLink>
        </section>
      </HomeSection>

      <HomeSection eyebrow="开始之前" title="两样东西就够了。">
        <div class="mt-8 grid gap-x-20 gap-y-10 md:grid-cols-2">
          <div v-for="need in NEEDS" :key="need.icon">
            <img :src="iconUrl(need.icon)" width="48" height="48" alt="" aria-hidden="true" class="block" />
            <h3 class="mt-2 text-24 font-semibold">{{ need.title }}</h3>
            <p class="text-muted-foreground mt-2">{{ need.text }}</p>
          </div>
        </div>
      </HomeSection>

      <HomeSection id="home-faq" eyebrow="常见问题" title="第一次来，先看这几条。">
        <Card class="mt-8 max-w-3xl gap-0 py-2">
          <CardContent class="px-4">
            <Accordion type="multiple">
              <AccordionItem v-for="[q, a] in FAQ" :key="q" :value="q">
                <AccordionTrigger class="py-4">{{ q }}</AccordionTrigger>
                <AccordionContent class="text-muted-foreground pb-5 leading-relaxed">{{ a }}</AccordionContent>
              </AccordionItem>
            </Accordion>
          </CardContent>
        </Card>
      </HomeSection>

      <!-- 结尾的号召：左边是标题和按钮，右边是加油姿势的吉祥物 -->
      <section class="grid items-center gap-x-24 gap-y-8 border-t py-24 md:grid-cols-[minmax(0,1fr)_auto] md:py-32" aria-labelledby="home-cta">
        <div>
          <h2 id="home-cta" class="text-32 leading-tight font-semibold tracking-tight md:text-40">今天就开始，<br />让两只眼睛一起看清楚。</h2>
          <HomeActions :invite="invite" />
          <p class="text-muted-foreground mt-4">{{ DISCLAIMER }}</p>
        </div>
        <Mascot :size="224" file="mascot-cheer-sticker.svg" class="max-sm:size-32 mx-auto" />
      </section>
    </main>

    <AppFooter />
  </div>
</template>

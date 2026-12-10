<script setup lang="ts">
import { TargetIcon, TriangleAlertIcon } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink } from "vue-router";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useMe } from "@/composables/useMe";
import { FOCUS_CARDS, GUIDE_FAQ } from "./content";

document.title = "使用指南 · 眼睛练习";

/** 训练重点：按这个人的隐斜类型给一张。还没确定的两种都看 */
const user = useMe();
const cards = computed(() => (user.value?.phoria ? FOCUS_CARDS.filter((c) => c.phoria === user.value?.phoria) : FOCUS_CARDS));
const both = computed(() => cards.value.length > 1);
</script>

<template>
  <div class="bg-background flex min-h-svh flex-col overflow-x-clip">
    <AppHeader />

    <main class="mx-auto flex w-full max-w-page flex-1 flex-col px-4 py-10 sm:px-8">
      <h1 class="text-32 font-semibold tracking-tight">使用指南</h1>
      <p class="text-muted-foreground mt-2 max-w-3xl">十分钟的准备，决定训练有没有效果。先看完这一页再开始。</p>

      <!-- 成段文字不铺满 1440：最宽 768（一行 48 个字左右）才好读。靠左排，标题和别的页面在同一个位置 -->
      <div class="mt-10 flex max-w-3xl flex-col gap-12">
        <section>
          <h2 class="text-24 font-semibold tracking-tight">开始之前</h2>
          <ul class="mt-4 flex flex-col gap-3 leading-relaxed list-disc pl-6 marker:text-muted-foreground">
            <li>一副红蓝眼镜（红绿也行）。两片颜色不同即可，左右戴反了在设置里对应上就可以。</li>
            <li>安静、光线偏暗的房间。屏幕正对你，不要斜着看；亮度调到舒服、不刺眼。</li>
            <li>距离固定在 40–60 厘米，每次一样。距离变了，同样的画面对应的训练量也会变。</li>
            <li>第一次用，先到<RouterLink to="/account/glasses" class="text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">设置</RouterLink>完成三项准备：确认哪只眼看红色、量距离、用尺子校准屏幕。</li>
          </ul>
        </section>

        <section>
          <h2 class="text-24 font-semibold tracking-tight">每次怎么练</h2>
          <ol class="mt-4 flex flex-col gap-3 leading-relaxed list-decimal pl-8 marker:text-muted-foreground marker:font-semibold marker:tabular-nums">
            <li>每天 1 次，10–15 分钟。宁少勿多，疲劳就停。</li>
            <li>顺序：先用同时视热身，再练双眼融合，最后用立体视收尾。新账号自带的那份日常流程就是按这个排的。</li>
            <li>在「清晰、单一」的范围内练。出现重影或持续模糊就退回来，不要眯眼、歪头或硬撑。</li>
            <li>两种颜色都要一直看得见。哪种颜色时有时无，说明那只眼此刻被抑制了：放松，或者到设置里把偏暗的一边调亮。</li>
            <li>每个游戏 3–5 分钟就够，中间看看远处休息一下。</li>
          </ol>
        </section>

        <div class="flex flex-col gap-4">
          <p v-if="both" class="text-muted-foreground">
            还没确定是哪一种隐斜的话，两张都看。到<RouterLink to="/account/profile" class="text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">「我的」</RouterLink>里选好以后，这里只留适合你的一张。
          </p>
          <Card v-for="card in cards" :key="card.phoria">
            <CardHeader>
              <h2 class="flex items-center gap-2 text-24 font-semibold tracking-tight">
                <TargetIcon class="text-primary size-5 shrink-0" aria-hidden="true" />
                {{ card.title }}
              </h2>
            </CardHeader>
            <CardContent class="flex flex-col gap-4 leading-relaxed">
              <p>{{ card.intro }}</p>
              <ul class="flex flex-col gap-3 list-disc pl-6 marker:text-muted-foreground">
                <li v-for="point in card.points" :key="point">{{ point }}</li>
              </ul>
            </CardContent>
          </Card>
        </div>

        <section>
          <h2 class="text-24 font-semibold tracking-tight">常见问题</h2>
          <Card class="mt-4 gap-0 py-2">
            <CardContent class="px-4">
              <Accordion type="multiple">
                <AccordionItem v-for="[q, a] in GUIDE_FAQ" :key="q" :value="q">
                  <AccordionTrigger class="py-4">{{ q }}</AccordionTrigger>
                  <AccordionContent class="text-muted-foreground pb-5 leading-relaxed">{{ a }}</AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <h2 class="flex items-center gap-2 text-24 font-semibold tracking-tight">
              <TriangleAlertIcon class="text-warning size-5 shrink-0" aria-hidden="true" />
              免责声明
            </h2>
          </CardHeader>
          <CardContent class="leading-relaxed">
            <p>本站是视觉训练的辅助工具，不构成医疗建议，也不能替代眼科或视光医师的诊断和治疗。训练中出现持续复视、头痛或恶心，请停练并就诊。</p>
          </CardContent>
        </Card>
      </div>
    </main>

    <AppFooter />
  </div>
</template>

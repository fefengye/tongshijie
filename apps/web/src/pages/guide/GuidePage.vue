<script setup lang="ts">
import { TargetIcon, TriangleAlertIcon } from "@lucide/vue";
import { RouterLink } from "vue-router";
import AppFooter from "@/components/AppFooter.vue";
import AppHeader from "@/components/AppHeader.vue";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { GUIDE_FAQ } from "./content";

document.title = "使用指南 · 眼睛练习";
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
            <li>顺序：先用同时视热身，再练双眼融合，最后用立体视收尾。大厅里的「外隐斜日常流程」就是按这个排的。</li>
            <li>在「清晰、单一」的范围内练。出现重影或持续模糊就退回来，不要眯眼、歪头或硬撑。</li>
            <li>两种颜色都要一直看得见。哪种颜色时有时无，说明那只眼此刻被抑制了：放松，或者到设置里把偏暗的一边调亮。</li>
            <li>每个游戏 3–5 分钟就够，中间看看远处休息一下。</li>
          </ol>
        </section>

        <Card>
          <CardHeader>
            <h2 class="flex items-center gap-2 text-24 font-semibold tracking-tight">
              <TargetIcon class="text-primary size-5 shrink-0" aria-hidden="true" />
              外隐斜的训练重点
            </h2>
          </CardHeader>
          <CardContent class="flex flex-col gap-4 leading-relaxed">
            <p>外隐斜是双眼在放松时偏向外侧，要靠额外的向内集合才能看成一个。训练的目标是让「轻松集合」的范围更大、更持久，而不是直接改变眼位。</p>
            <ul class="flex flex-col gap-3 list-disc pl-6 marker:text-muted-foreground">
              <li>优先练：集合保持、手动集合、拉近推远。重点看三个数——集合保持的峰值、清晰单视范围里集合一侧的数值、能连续保持的时间。</li>
              <li>散开方向（散开保持、手动散开）以「维持」为目标。练到不舒服就停，不要追求更大的量。</li>
              <li>同时视和立体视游戏可以加「集合负荷」：在向内集合的状态下完成，更接近日常用眼。</li>
              <li>通常要坚持数周到数月才会感到变化。建议先在视光门诊做一次双眼视功能检查（眼位、融像范围、调节功能），带着结果练更有数，复查时也有对照。</li>
            </ul>
          </CardContent>
        </Card>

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

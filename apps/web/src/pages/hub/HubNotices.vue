<script setup lang="ts">
import { CircleAlertIcon, CloudUploadIcon, HistoryIcon, UserIcon } from "@lucide/vue";
import { computed, onScopeDispose, ref } from "vue";
import { RouterLink } from "vue-router";
import { toast } from "vue-sonner";
import { importAskedKey, importLegacy, legacyImportable } from "@/core/legacyImport";
import { onOutbox, pendingCount, rejectedCount } from "@/core/recorder";
import { loadStats } from "@/core/stats";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAction } from "@/composables/useAction";
import { useMe } from "@/composables/useMe";

/** 大厅顶上的提示：资料里还没选的几项（隐斜类型、非主视眼）、还没上传的记录、服务器不收的记录，和旧版本留在本机的记录要不要导入 */
const user = useMe();
const userId = computed(() => user.value?.id);
/** 资料里还没选的几项，缺哪项提哪项：选了隐斜类型，提示和指南里的重点才按这个人的情况来；
 *  选了非主视眼，有的游戏才把关键的画面交给它看。都选了就不再提 */
const missing = computed(() => {
  const u = user.value;
  const items: Array<[string, string]> = [];
  if (u && !u.phoria) items.push(["隐斜类型", "选了以后，训练提示和使用指南里的重点都按你的情况来。"]);
  if (u && !u.nonDominantEye) items.push(["非主视眼", "选了以后，有的游戏会把关键的画面交给它来练。"]);
  return items;
});

/** 还留在这台设备上、没传上去的场次 */
const waiting = ref(userId.value ? pendingCount(userId.value) : 0);
/** 服务器无法接收、只能留在本机的条数 */
const rejected = ref(rejectedCount());
/** 旧版本存在本机的记录。一个人只问一次 */
const importable = ref(userId.value && !localStorage.getItem(importAskedKey(userId.value)) ? legacyImportable().length : 0);

// 传上去了、或者又多了一场没传的，数字要跟着变
const off = onOutbox(() => {
  waiting.value = userId.value ? pendingCount(userId.value) : 0;
  rejected.value = rejectedCount();
});
onScopeDispose(off);

const { busy, run } = useAction();

async function accept(): Promise<void> {
  const n = await importLegacy();
  // 导入的记录不在刚才的汇总里，重取一次大厅的数字才是新的
  await loadStats();
  importable.value = 0;
  toast.success(`已把 ${n} 条旧记录导入账号`);
}

function decline(): void {
  if (userId.value) localStorage.setItem(importAskedKey(userId.value), "1");
  importable.value = 0;
}
</script>

<template>
  <div v-if="missing.length || waiting || rejected || importable" class="flex flex-col gap-2 pt-2">
    <Alert v-if="missing.length" role="status">
      <UserIcon />
      <AlertTitle>{{ missing.length === 1 ? `选一下你的${missing[0][0]}` : "基本资料里还有两项没选" }}</AlertTitle>
      <AlertDescription>
        <span v-for="[name, why] in missing" :key="name" class="block">{{ missing.length === 1 ? why : `${name}：${why}` }}</span>
      </AlertDescription>
      <div class="col-start-2 mt-2">
        <Button as-child variant="outline">
          <RouterLink to="/account/profile">去选择</RouterLink>
        </Button>
      </div>
    </Alert>
    <Alert v-if="waiting" role="status">
      <CloudUploadIcon />
      <AlertDescription>有 {{ waiting }} 场成绩还没上传到账号，联网后自动上传。</AlertDescription>
    </Alert>
    <Alert v-if="rejected" variant="destructive" role="status">
      <CircleAlertIcon />
      <AlertDescription>有 {{ rejected }} 条记录服务器无法接收，已保留在本机。</AlertDescription>
    </Alert>
    <Alert v-if="importable" role="status">
      <HistoryIcon />
      <AlertTitle>这台设备上还有旧版本存在本机的 {{ importable }} 条训练记录。</AlertTitle>
      <AlertDescription>要导入到当前账号吗？</AlertDescription>
      <div class="col-start-2 mt-2 flex gap-2">
        <Button type="button" variant="outline" :disabled="busy" @click="decline">不用了</Button>
        <Button type="button" :disabled="busy" @click="run(accept)">{{ busy ? "请稍候…" : "导入" }}</Button>
      </div>
    </Alert>
  </div>
</template>

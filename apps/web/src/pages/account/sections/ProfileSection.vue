<script setup lang="ts">
import type { Eye, Phoria } from "@eye/shared";
import { NICKNAME_MAX } from "@eye/shared";
import type { AcceptableValue } from "reka-ui";
import { computed, ref } from "vue";
import { toast } from "vue-sonner";
import { updateProfile } from "@/core/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import SettingRow from "@/components/SettingRow.vue";
import { useAction } from "@/composables/useAction";
import { useMe } from "@/composables/useMe";
import { usePlans } from "@/composables/usePlans";

const user = useMe();
const plan = usePlans();

// ---- 昵称：先改在输入框里，点了保存才提交 ----
const nickname = ref(user.value?.nickname ?? "");
const nicknameErrors = ref<Record<string, string>>({});
const { busy: savingNickname, run: saveNickname } = useAction(nicknameErrors, ["nickname"]);

async function submitNickname(): Promise<void> {
  const next = nickname.value.trim();
  if (next === (user.value?.nickname ?? "")) return;
  await saveNickname(async () => {
    await updateProfile({ nickname: next || null });
    toast.success("已保存");
  });
}

// ---- 隐斜类型：选了就保存。「还没确定」在资料里是 null ----
const UNSET = "unset";
const phoria = computed(() => user.value?.phoria ?? UNSET);
const { run: savePhoria } = useAction();

async function pickPhoria(value: AcceptableValue | AcceptableValue[]): Promise<void> {
  // 再点一次已经选中的项不让它取消（这时发来的是空的）
  if (value !== UNSET && value !== "exo" && value !== "eso") return;
  if (value === phoria.value) return;
  await savePhoria(async () => {
    await updateProfile({ phoria: value === UNSET ? null : (value as Phoria) });
    // 计划是用户自己排的，不跟着类型改；有进行中的计划时说一声，免得以为它也换了
    toast.success(plan.value ? "已保存。进行中的计划没有自动改。" : "已保存");
  });
}

// ---- 非主视眼：选了就保存。「不选」在资料里是 null，按钮组里用一个固定的值代表它 ----
const NONE = "none";
const eye = computed(() => user.value?.nonDominantEye ?? NONE);
const { run: saveEye } = useAction();

async function pickEye(value: AcceptableValue | AcceptableValue[]): Promise<void> {
  // 再点一次已经选中的项不让它取消（这时发来的是空的）
  if (value !== NONE && value !== "left" && value !== "right") return;
  if (value === eye.value) return;
  await saveEye(async () => {
    await updateProfile({ nonDominantEye: value === NONE ? null : (value as Eye) });
    toast.success("已保存");
  });
}
</script>

<template>
  <SettingRow title="昵称" description="会显示在训练记录里。">
    <div class="flex flex-col items-end gap-2">
      <Input v-model="nickname" :maxlength="NICKNAME_MAX" placeholder="不填也可以" autocomplete="off" aria-label="昵称" class="w-64" :aria-invalid="!!nicknameErrors.nickname" />
      <p v-if="nicknameErrors.nickname" class="text-destructive">{{ nicknameErrors.nickname }}</p>
    </div>
    <Button :disabled="savingNickname" @click="submitNickname">{{ savingNickname ? "请稍候…" : "保存" }}</Button>
  </SettingRow>
  <Separator />
  <SettingRow title="隐斜类型" description="决定训练提示和使用指南里的重点。改了以后，进行中的计划不会自动改。">
    <ToggleGroup :model-value="phoria" type="single" variant="outline" aria-label="隐斜类型" @update:model-value="pickPhoria">
      <ToggleGroupItem :value="UNSET">还没确定</ToggleGroupItem>
      <ToggleGroupItem value="exo">外隐斜</ToggleGroupItem>
      <ToggleGroupItem value="eso">内隐斜</ToggleGroupItem>
    </ToggleGroup>
  </SettingRow>
  <Separator />
  <SettingRow title="非主视眼" description="有的游戏把关键的画面交给这只眼看，让它多参与。不选的话，这些游戏里两只眼轮着来。">
    <ToggleGroup :model-value="eye" type="single" variant="outline" aria-label="非主视眼" @update:model-value="pickEye">
      <ToggleGroupItem :value="NONE">不选</ToggleGroupItem>
      <ToggleGroupItem value="left">左眼</ToggleGroupItem>
      <ToggleGroupItem value="right">右眼</ToggleGroupItem>
    </ToggleGroup>
  </SettingRow>
</template>

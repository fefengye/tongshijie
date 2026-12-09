<script setup lang="ts">
import type { Eye } from "@eye/shared";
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

const user = useMe();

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

// ---- 非主视眼：选了就保存。「不填」在资料里是 null，按钮组里用一个固定的值代表它 ----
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
  <SettingRow title="非主视眼" description="只是资料，不影响任何训练逻辑。">
    <ToggleGroup :model-value="eye" type="single" variant="outline" aria-label="非主视眼" @update:model-value="pickEye">
      <ToggleGroupItem :value="NONE">不填</ToggleGroupItem>
      <ToggleGroupItem value="left">左眼</ToggleGroupItem>
      <ToggleGroupItem value="right">右眼</ToggleGroupItem>
    </ToggleGroup>
  </SettingRow>
</template>

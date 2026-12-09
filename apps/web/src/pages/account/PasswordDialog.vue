<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { changePasswordSchema, fieldErrors } from "@eye/shared";
import { toast } from "vue-sonner";
import { changePassword } from "@/core/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAction } from "@/composables/useAction";

// 点「修改密码」才弹出来，页面上不放表单。触发按钮由外面通过默认插槽传进来
const open = ref(false);
const form = reactive({ currentPassword: "", newPassword: "", confirm: "" });
const errors = ref<Record<string, string>>({});
const { busy, run } = useAction(errors, ["currentPassword", "newPassword"]);

// 关掉时清空，下次打开是干净的
watch(open, (now) => {
  if (now) return;
  form.currentPassword = "";
  form.newPassword = "";
  form.confirm = "";
  errors.value = {};
});

async function submit(): Promise<void> {
  const parsed = changePasswordSchema.safeParse({ currentPassword: form.currentPassword, newPassword: form.newPassword });
  errors.value = parsed.success ? {} : fieldErrors(parsed.error);
  if (!parsed.success) return;
  if (form.confirm !== parsed.data.newPassword) {
    errors.value = { confirm: "两次输入的新密码不一样" };
    return;
  }
  if (!(await run(() => changePassword(parsed.data)))) return;
  open.value = false;
  toast.success("密码已修改，其它设备已下线");
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child><slot /></DialogTrigger>
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>修改密码</DialogTitle>
        <DialogDescription>改完后其它设备上的登录会全部下线，当前这台保持登录。</DialogDescription>
      </DialogHeader>
      <form class="flex flex-col gap-6" novalidate @submit.prevent="submit">
        <FieldGroup>
          <Field :data-invalid="!!errors.currentPassword">
            <FieldLabel for="current-password">当前密码</FieldLabel>
            <Input id="current-password" v-model="form.currentPassword" type="password" autocomplete="current-password" :aria-invalid="!!errors.currentPassword" />
            <FieldError v-if="errors.currentPassword">{{ errors.currentPassword }}</FieldError>
          </Field>
          <Field :data-invalid="!!errors.newPassword">
            <FieldLabel for="new-password">新密码</FieldLabel>
            <Input id="new-password" v-model="form.newPassword" type="password" autocomplete="new-password" :aria-invalid="!!errors.newPassword" />
            <FieldDescription v-if="!errors.newPassword">至少 8 位。</FieldDescription>
            <FieldError v-else>{{ errors.newPassword }}</FieldError>
          </Field>
          <Field :data-invalid="!!errors.confirm">
            <FieldLabel for="confirm-password">再输一次新密码</FieldLabel>
            <Input id="confirm-password" v-model="form.confirm" type="password" autocomplete="new-password" :aria-invalid="!!errors.confirm" />
            <FieldError v-if="errors.confirm">{{ errors.confirm }}</FieldError>
          </Field>
        </FieldGroup>
        <DialogFooter :show-close-button="false">
          <Button type="button" variant="outline" :disabled="busy" @click="open = false">取消</Button>
          <Button type="submit" :disabled="busy">{{ busy ? "请稍候…" : "确认修改" }}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

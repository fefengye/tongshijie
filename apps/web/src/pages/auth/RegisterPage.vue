<script setup lang="ts">
import { fieldErrors, registerSchema } from "@eye/shared";
import { CircleAlertIcon } from "@lucide/vue";
import type { AcceptableValue } from "reka-ui";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { messageOf } from "@/core/api";
import { afterSignIn, authOptions, register } from "@/core/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAction } from "@/composables/useAction";
import AuthCard from "./AuthCard.vue";
import { altTo, nextOf } from "./next";
import PasswordInput from "./PasswordInput.vue";

document.title = "注册 · 眼睛练习";

const route = useRoute();
const router = useRouter();
// 注册以后要去的页面：地址里带着 next 就回那个页面，否则回大厅
const next = computed(() => nextOf(route.query));

const email = ref("");
const password = ref("");
const inviteCode = ref("");
// 隐斜类型：默认还没确定。再点一次已经选中的项不让它取消（这时发来的是空的）
const UNSET = "unset";
const phoria = ref(UNSET);
function pickPhoria(value: AcceptableValue | AcceptableValue[]): void {
  if (value === UNSET || value === "exo" || value === "eso") phoria.value = value;
}
const errors = ref<Record<string, string>>({});
// 服务器没说是哪个输入框的问题（试得太频繁）：写在表单里，理由同登录页
const failure = ref("");
const { busy, run } = useAction(errors, ["email", "password", "inviteCode"], (message) => (failure.value = message));

// 是开放注册还是只限邀请码，要先问服务器：只有限邀请码时才有邀请码这一栏
const inviteOnly = ref(false);
const loading = ref(true);
const error = ref("");
async function load(): Promise<void> {
  loading.value = true;
  error.value = "";
  try {
    inviteOnly.value = (await authOptions()).registration === "invite";
  } catch (err) {
    error.value = messageOf(err);
  } finally {
    loading.value = false;
  }
}
void load();

async function submit(): Promise<void> {
  failure.value = "";
  const parsed = registerSchema.safeParse({
    email: email.value,
    password: password.value,
    inviteCode: inviteCode.value || undefined,
    phoria: phoria.value === UNSET ? null : phoria.value,
  });
  errors.value = parsed.success ? {} : fieldErrors(parsed.error);
  if (!parsed.success) return;
  // 邀请码制下必须填。校验规则里它是可填可不填的，因为开放注册时用不到，所以这里单独查
  if (inviteOnly.value && !parsed.data.inviteCode) {
    errors.value = { inviteCode: "请输入邀请码" };
    return;
  }
  await run(async () => {
    await register(parsed.data);
    await afterSignIn();
    await router.replace(next.value);
  });
}
</script>

<template>
  <AuthCard title="注册" description="一个账号对应一位训练者。">
    <!-- 注册方式还没取到：先用占位条占着位置 -->
    <div v-if="loading" class="flex flex-col gap-6" aria-busy="true" aria-label="正在加载">
      <div v-for="i in 2" :key="i" class="flex flex-col gap-2">
        <Skeleton class="h-5 w-16" />
        <Skeleton class="h-10 w-full rounded-lg" />
      </div>
    </div>
    <p v-else-if="error" class="text-muted-foreground flex flex-wrap items-center gap-2" role="alert">
      <span>注册方式没加载出来（{{ error }}）</span>
      <Button variant="link" class="p-0" @click="load">重试</Button>
    </p>
    <form v-else class="flex flex-col gap-6" novalidate @submit.prevent="submit">
      <Alert v-if="failure" variant="destructive" role="alert">
        <CircleAlertIcon />
        <AlertDescription>{{ failure }}</AlertDescription>
      </Alert>
      <FieldGroup>
        <Field :data-invalid="!!errors.email">
          <FieldLabel for="email">邮箱</FieldLabel>
          <Input id="email" v-model="email" type="email" autocomplete="email" :aria-invalid="!!errors.email" />
          <FieldError v-if="errors.email">{{ errors.email }}</FieldError>
        </Field>
        <Field :data-invalid="!!errors.password">
          <FieldLabel for="password">密码</FieldLabel>
          <PasswordInput id="password" v-model="password" autocomplete="new-password" :invalid="!!errors.password" />
          <FieldDescription v-if="!errors.password">至少 8 位。</FieldDescription>
          <FieldError v-else>{{ errors.password }}</FieldError>
        </Field>
        <Field v-if="inviteOnly" :data-invalid="!!errors.inviteCode">
          <FieldLabel for="invite-code">邀请码</FieldLabel>
          <Input id="invite-code" v-model="inviteCode" autocomplete="off" placeholder="例如 ABCDE-FGHJK" :aria-invalid="!!errors.inviteCode" />
          <FieldDescription v-if="!errors.inviteCode">目前仅限邀请注册，请向站长索要邀请码。<br />不区分大小写。</FieldDescription>
          <FieldError v-else>{{ errors.inviteCode }}</FieldError>
        </Field>
        <FieldSet>
          <FieldLegend>你是哪一种隐斜？</FieldLegend>
          <ToggleGroup :model-value="phoria" type="single" variant="outline" aria-label="隐斜类型" @update:model-value="pickPhoria">
            <ToggleGroupItem :value="UNSET">还没确定</ToggleGroupItem>
            <ToggleGroupItem value="exo">外隐斜</ToggleGroupItem>
            <ToggleGroupItem value="eso">内隐斜</ToggleGroupItem>
          </ToggleGroup>
          <FieldDescription>按双眼视功能检查的结果选。它决定新账号自带的训练安排，以后在「我的」里能改。</FieldDescription>
        </FieldSet>
      </FieldGroup>
      <Button type="submit" class="w-full" :disabled="busy">{{ busy ? "请稍候…" : "注册" }}</Button>
    </form>
    <p class="text-muted-foreground mt-6 text-center">
      已有账号？
      <RouterLink :to="altTo('/login', next)" class="text-primary ml-1 font-semibold underline-offset-4 hover:underline">登录</RouterLink>
    </p>
  </AuthCard>
</template>

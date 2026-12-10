<script setup lang="ts">
import { fieldErrors, loginSchema } from "@eye/shared";
import { CircleAlertIcon } from "@lucide/vue";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { afterSignIn, login } from "@/core/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAction } from "@/composables/useAction";
import AuthCard from "./AuthCard.vue";
import { altTo, nextOf } from "./next";
import PasswordInput from "./PasswordInput.vue";

document.title = "登录 · 眼睛练习";

const route = useRoute();
const router = useRouter();
// 登录以后要去的页面：地址里带着 next 就回那个页面，否则回大厅
const next = computed(() => nextOf(route.query));

const email = ref("");
const password = ref("");
const errors = ref<Record<string, string>>({});
// 服务器没说是哪个输入框的问题（邮箱或密码不对、试得太频繁）：写在表单里。这句话要边看边改，浮一下就没了不行
const failure = ref("");
const { busy, run } = useAction(errors, ["email", "password"], (message) => (failure.value = message));

async function submit(): Promise<void> {
  failure.value = "";
  const parsed = loginSchema.safeParse({ email: email.value, password: password.value });
  errors.value = parsed.success ? {} : fieldErrors(parsed.error);
  if (!parsed.success) return;
  await run(async () => {
    await login(parsed.data);
    await afterSignIn();
    await router.replace(next.value);
  });
}
</script>

<template>
  <AuthCard title="登录" description="登录后开始训练。">
    <form class="flex flex-col gap-6" novalidate @submit.prevent="submit">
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
          <PasswordInput id="password" v-model="password" autocomplete="current-password" :invalid="!!errors.password" />
          <FieldError v-if="errors.password">{{ errors.password }}</FieldError>
        </Field>
      </FieldGroup>
      <Button type="submit" class="w-full" :disabled="busy">{{ busy ? "请稍候…" : "登录" }}</Button>
    </form>
    <p class="text-muted-foreground mt-6 text-center">
      还没有账号？
      <RouterLink :to="altTo('/register', next)" class="text-primary ml-1 font-semibold underline-offset-4 hover:underline">注册</RouterLink>
    </p>
  </AuthCard>
</template>

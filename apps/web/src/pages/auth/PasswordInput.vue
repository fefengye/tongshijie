<script setup lang="ts">
// 密码输入框，右边一个显示／隐藏的按钮：怀疑自己输错了的时候，看一眼就行，不用删掉重打
import { EyeIcon, EyeOffIcon } from "@lucide/vue";
import { ref } from "vue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

defineProps<{ id: string; autocomplete: string; invalid?: boolean }>();

const model = defineModel<string>({ default: "" });
const show = ref(false);
</script>

<template>
  <div class="relative">
    <Input :id="id" v-model="model" :type="show ? 'text' : 'password'" :autocomplete="autocomplete" class="pr-10" :aria-invalid="invalid" />
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      class="text-muted-foreground absolute top-1/2 right-1 -translate-y-1/2"
      :aria-label="show ? '隐藏密码' : '显示密码'"
      :aria-pressed="show"
      @click="show = !show"
    >
      <EyeOffIcon v-if="show" />
      <EyeIcon v-else />
    </Button>
  </div>
</template>

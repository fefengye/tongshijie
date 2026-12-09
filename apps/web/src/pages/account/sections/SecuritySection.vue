<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { LogOutIcon, SmartphoneIcon } from "@lucide/vue";
import { toast } from "vue-sonner";
import { logout, revokeOthers } from "@/core/auth";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import SettingRow from "@/components/SettingRow.vue";
import { useAction } from "@/composables/useAction";
import { useMe } from "@/composables/useMe";
import PasswordDialog from "../PasswordDialog.vue";

const user = useMe();
const createdText = computed(() => {
  const created = new Date(user.value?.createdAt ?? "");
  return `${created.getFullYear()} 年 ${created.getMonth() + 1} 月 ${created.getDate()} 日`;
});

const router = useRouter();
const { busy: revoking, run: revoke } = useAction();
const { busy: leaving, run: leave } = useAction();

async function revokeOtherDevices(): Promise<void> {
  const n = await revokeOthers();
  toast.success(n ? `已让 ${n} 台其它设备下线` : "没有其它设备在登录");
}

async function quit(): Promise<void> {
  await logout();
  // 自己点退出的，登录页不要带「登录后回到哪」的参数：登出时守卫会带着它跳一次，这里把地址换干净
  await router.replace("/login");
}
</script>

<template>
  <SettingRow title="账号" :description="user?.email" />
  <Separator />
  <SettingRow title="注册时间" :description="createdText" />
  <Separator />
  <SettingRow title="密码" description="········">
    <PasswordDialog>
      <Button variant="outline">修改密码</Button>
    </PasswordDialog>
  </SettingRow>
  <Separator />
  <SettingRow title="登录设备" description="让别的手机、平板或电脑上的登录全部失效，当前这台保持登录。">
    <Button variant="outline" :disabled="revoking" @click="revoke(revokeOtherDevices)"><SmartphoneIcon data-icon="inline-start" />{{ revoking ? "请稍候…" : "退出其他设备" }}</Button>
  </SettingRow>
  <Separator />
  <SettingRow title="退出登录" description="退出后，在这台设备上要重新输入密码。">
    <Button variant="destructive" :disabled="leaving" @click="leave(quit)"><LogOutIcon data-icon="inline-start" />{{ leaving ? "请稍候…" : "退出登录" }}</Button>
  </SettingRow>
</template>

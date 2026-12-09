<script setup lang="ts">
import { ref } from "vue";
import { DownloadIcon } from "@lucide/vue";
import { toast } from "vue-sonner";
import { discardRejected, rejectedCount } from "@/core/recorder";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import SettingRow from "@/components/SettingRow.vue";

// 服务器无法接收、留在这台设备上的记录。丢弃以后就找不回来，所以要确认
const rejected = ref(rejectedCount());

function discard(): void {
  discardRejected();
  rejected.value = 0;
  toast.success("已丢弃");
}
</script>

<template>
  <SettingRow title="导出" description="训练记录保存在服务器上，只有登录了这个账号才能查看。可以随时导出一个 JSON 文件，里面有账号资料、眼镜设置和全部训练记录。">
    <Button variant="outline" as-child>
      <a href="/api/export" download="eye-exercise-export.json"><DownloadIcon data-icon="inline-start" />导出我的数据</a>
    </Button>
  </SettingRow>
  <template v-if="rejected">
    <Separator />
    <SettingRow title="传不上去的记录" :description="`有 ${rejected} 条记录服务器无法接收，留在这台设备的浏览器里。`">
      <AlertDialog>
        <AlertDialogTrigger as-child><Button variant="destructive">丢弃这些记录</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>丢弃这 {{ rejected }} 条记录？</AlertDialogTitle>
            <AlertDialogDescription>这些是服务器无法接收的记录。丢弃后找不回来。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" @click="discard">丢弃</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingRow>
  </template>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from "vue";
import PageLoading from "@/components/PageLoading.vue";
import { useMe } from "@/composables/useMe";
import { reportLoadError } from "./loadError";
import LegacyPage from "./LegacyPage.vue";
import { renderHome } from "@/ui/homePage";

// 根地址：已经登录的进大厅，没登录的看到首页。
// 大厅是 Vue 页面，进到这个地址才去取它的代码；首页还没迁，原样挂进来
const HubPage = defineAsyncComponent({
  loader: () => import("@/pages/hub/HubPage.vue"),
  loadingComponent: PageLoading,
  onError: (err, _retry, fail) => {
    reportLoadError(err);
    fail();
  },
});

const user = useMe();
</script>

<template>
  <HubPage v-if="user" />
  <LegacyPage v-else :draw="renderHome" />
</template>

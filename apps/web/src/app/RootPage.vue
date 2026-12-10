<script setup lang="ts">
import { defineAsyncComponent } from "vue";
import PageLoading from "@/components/PageLoading.vue";
import { useMe } from "@/composables/useMe";
import { reportLoadError } from "./loadError";

// 根地址：已经登录的进大厅，没登录的看到首页。
// 两页都按页拆包，进到这个地址才去取对应那一页的代码；取的时候先显示加载圈，取不到就提示刷新
const onError = (err: Error, _retry: () => void, fail: () => void) => {
  reportLoadError(err);
  fail();
};
const HubPage = defineAsyncComponent({ loader: () => import("@/pages/hub/HubPage.vue"), loadingComponent: PageLoading, onError });
const HomePage = defineAsyncComponent({ loader: () => import("@/pages/home/HomePage.vue"), loadingComponent: PageLoading, onError });

const user = useMe();
</script>

<template>
  <HubPage v-if="user" />
  <HomePage v-else />
</template>

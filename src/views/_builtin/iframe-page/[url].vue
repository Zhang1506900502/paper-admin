<script setup lang="ts">
import { NResult } from 'naive-ui';

interface Props {
  url: string;
}

defineProps<Props>();
</script>

<template>
  <div class="h-full flex-center p-24px">
    <NResult status="403" title="外链嵌入已禁用" description="出于安全策略，管理后台不允许通过 iframe 加载外部页面。" />
  </div>
</template>

<style scoped></style>

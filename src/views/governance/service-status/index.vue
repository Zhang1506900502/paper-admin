<script setup lang="ts">
// Route domain: governance.
import { computed, ref } from 'vue';
import { fetchAdminServiceStatus } from '@/service/api';
defineOptions({ name: 'ServiceStatus' });
const loading = ref(false);
const status = ref<Api.Admin.ServiceStatus>({ overall: 'unknown', items: [] });
const healthyCount = computed(() => status.value.items.filter(i => i.status === 'healthy').length);
const statusLabel: Record<string, string> = { healthy: '正常', unavailable: '不可用', not_configured: '未配置' };
const statusType = (v: string) =>
  (({ healthy: 'success', unavailable: 'error', not_configured: 'warning' }) as const)[v] || 'default';
const icon: Record<string, string> = {
  application: 'mdi:application-braces-outline',
  database: 'mdi:database-outline',
  cache: 'mdi:memory',
  search: 'mdi:magnify-scan',
  'object-storage': 'mdi:folder-network-outline',
  configuration: 'mdi:tune-variant'
};
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
async function load() {
  loading.value = true;
  const { data } = await fetchAdminServiceStatus();
  if (data) status.value = data;
  loading.value = false;
}
load();
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>PLATFORM PULSE</p>
        <h1>服务状态</h1>
        <span>从管理服务主动探测应用、数据库、缓存、搜索、对象存储和配置中心。</span>
      </div>
      <NButton :loading="loading" @click="load">
        <template #icon><SvgIcon icon="mdi:refresh" /></template>
        重新检测
      </NButton>
    </NCard>
    <NAlert :type="status.overall === 'healthy' ? 'success' : 'warning'" :bordered="false">
      {{
        status.overall === 'healthy'
          ? '全部关键依赖连接正常。'
          : `当前 ${healthyCount} / ${status.items.length} 项正常，请根据错误信息检查本地或容器运行状态。`
      }}
    </NAlert>
    <NGrid cols="1 s:2 l:3" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi v-for="item in status.items" :key="item.name">
        <NCard :bordered="false" class="service-card">
          <div class="service-head">
            <span class="service-icon"><SvgIcon :icon="icon[item.kind] || 'mdi:server-outline'" /></span>
            <NTag :type="statusType(item.status)" size="small">{{ statusLabel[item.status] || item.status }}</NTag>
          </div>
          <h3>{{ item.name }}</h3>
          <code>{{ item.target }}</code>
          <div class="service-meta">
            <span>{{ item.latency_ms }} ms</span>
            <span>{{ date(item.checked_at) }}</span>
          </div>
          <p :class="{ risk: item.status !== 'healthy' }">{{ item.message }}</p>
        </NCard>
      </NGi>
    </NGrid>
  </NSpace>
</template>

<style scoped>
.page-intro :deep(.n-card__content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 24px;
}
.page-intro p {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.page-intro h1 {
  margin: 0;
  font-size: 24px;
}
.page-intro span {
  color: var(--n-text-color-3);
  font-size: 12px;
}
.service-card {
  min-height: 196px;
}
.service-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.service-icon {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border-radius: 9px;
  background: rgba(var(--primary-color), 0.1);
  color: rgb(var(--primary-500-color));
  font-size: 20px;
}
.service-card h3 {
  margin: 15px 0 4px;
  font-size: 16px;
}
.service-card code {
  display: block;
  overflow: hidden;
  color: var(--n-text-color-3);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.service-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 18px;
  padding-top: 10px;
  border-top: 1px solid var(--n-border-color);
  color: var(--n-text-color-3);
  font-size: 10px;
}
.service-card p {
  margin: 10px 0 0;
  color: #12a06a;
  font-size: 11px;
  line-height: 1.5;
}
.service-card p.risk {
  color: #d64545;
}
</style>

<script setup lang="ts">
import { computed } from 'vue';
import { useAppStore } from '@/store/modules/app';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'HeaderBanner' });

const props = defineProps<{ stats: Api.Stats.UserStats | null }>();

const appStore = useAppStore();
const authStore = useAuthStore();

const gap = computed(() => (appStore.isMobile ? 0 : 16));

const statisticData = computed(() => [
  { id: 0, label: '我的文件', value: String(props.stats?.my_files_count ?? '-') },
  { id: 1, label: '知识库', value: String(props.stats?.knowledge_count ?? '-') },
  { id: 2, label: '团队文件', value: String(props.stats?.team_files_count ?? '-') }
]);

const avatarSrc = computed(
  () => authStore.userInfo.avatar || 'https://ui-avatars.com/api/?name=' + (authStore.userInfo.userName || 'U')
);
</script>

<template>
  <NCard :bordered="false" class="card-wrapper">
    <NGrid :x-gap="gap" :y-gap="16" responsive="screen" item-responsive>
      <NGi span="24 s:24 m:18">
        <div class="flex-y-center">
          <div class="size-72px shrink-0 overflow-hidden rd-1/2">
            <img :src="avatarSrc" class="size-full object-cover" />
          </div>
          <div class="pl-12px">
            <h3 class="text-18px font-semibold">
              早安，{{ authStore.userInfo.nickname || authStore.userInfo.userName }}，今天又是充满活力的一天！
            </h3>
            <p class="text-#999 leading-30px">{{ authStore.userInfo.email || '欢迎使用逻辑猫管理后台' }}</p>
          </div>
        </div>
      </NGi>
      <NGi span="24 s:24 m:6">
        <NSpace :size="24" justify="end">
          <NStatistic
            v-for="item in statisticData"
            :key="item.id"
            class="whitespace-nowrap"
            :label="item.label"
            :value="item.value"
          />
        </NSpace>
      </NGi>
    </NGrid>
  </NCard>
</template>

<style scoped></style>

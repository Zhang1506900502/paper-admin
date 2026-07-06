<script setup lang="ts">
import { computed } from 'vue';
import { createReusableTemplate } from '@vueuse/core';
import { useThemeStore } from '@/store/modules/theme';

defineOptions({ name: 'CardData' });

const props = defineProps<{ stats: Api.Stats.UserStats | null }>();

interface CardData {
  key: string;
  title: string;
  value: number;
  unit: string;
  color: { start: string; end: string };
  icon: string;
}

function formatBytes(bytes: number): number {
  return Math.round(bytes / 1024 / 1024);
}

const cardData = computed<CardData[]>(() => [
  {
    key: 'myFiles',
    title: '我的文件',
    value: props.stats?.my_files_count ?? 0,
    unit: '',
    color: { start: '#ec4786', end: '#b955a4' },
    icon: 'ant-design:file-outlined'
  },
  {
    key: 'knowledge',
    title: '知识库',
    value: props.stats?.knowledge_count ?? 0,
    unit: '',
    color: { start: '#865ec0', end: '#5144b4' },
    icon: 'ant-design:book-outlined'
  },
  {
    key: 'teamFiles',
    title: '团队文件',
    value: props.stats?.team_files_count ?? 0,
    unit: '',
    color: { start: '#56cdf3', end: '#719de3' },
    icon: 'ant-design:team-outlined'
  },
  {
    key: 'storage',
    title: '已用存储 (MB)',
    value: formatBytes(props.stats?.used_storage ?? 0),
    unit: '',
    color: { start: '#fcbc25', end: '#f68057' },
    icon: 'ant-design:cloud-outlined'
  }
]);

interface GradientBgProps {
  gradientColor: string;
}

const [DefineGradientBg, GradientBg] = createReusableTemplate<GradientBgProps>();

const themeStore = useThemeStore();

function getGradientColor(color: CardData['color']) {
  return `linear-gradient(to bottom right, ${color.start}, ${color.end})`;
}
</script>

<template>
  <NCard :bordered="false" size="small" class="card-wrapper">
    <DefineGradientBg v-slot="{ $slots, gradientColor }">
      <div
        class="px-16px pb-4px pt-8px text-white"
        :style="{ backgroundImage: gradientColor, borderRadius: themeStore.themeRadius + 'px' }"
      >
        <component :is="$slots.default" />
      </div>
    </DefineGradientBg>

    <NGrid cols="s:1 m:2 l:4" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi v-for="item in cardData" :key="item.key">
        <GradientBg :gradient-color="getGradientColor(item.color)" class="flex-1">
          <h3 class="text-16px">{{ item.title }}</h3>
          <div class="flex justify-between pt-12px">
            <SvgIcon :icon="item.icon" class="text-32px" />
            <CountTo
              :prefix="item.unit"
              :start-value="1"
              :end-value="item.value"
              class="text-30px text-white dark:text-dark"
            />
          </div>
        </GradientBg>
      </NGi>
    </NGrid>
  </NCard>
</template>

<style scoped></style>

const chartLabels: Record<string, string> = {
  flowchart: '流程图',
  network: '拓扑图',
  tree: '结构树',
  swimlane: '泳道图',
  timeline: '时间轴',
  generated: '机理示意图',
  bar: '柱状图',
  line: '折线图',
  area: '面积图',
  scatter: '散点图',
  pie: '饼图'
};

export function chartLabel(type: string) {
  return Object.hasOwn(chartLabels, type) ? chartLabels[type] : type;
}

const modeLabels: Record<string, string> = {
  deterministic_svg: '免费矢量',
  deterministic_chart: '免费统计图',
  ai_image: 'AI 整图',
  ai_redraw: 'AI 重绘'
};

export function visualSummary(raw: unknown) {
  const item = raw as Record<string, unknown> | null;
  const type = typeof item?.semanticType === 'string' ? item.semanticType.trim().toLowerCase() : '';
  const mode = typeof item?.renderMode === 'string' ? item.renderMode : '';
  return {
    type: chartLabel(type) || '未指定图型',
    mode: Object.hasOwn(modeLabels, mode) ? modeLabels[mode] : mode || '按图型默认渲染',
    role: typeof item?.sectionRole === 'string' ? item.sectionRole : '',
    scenario: typeof item?.scenario === 'string' ? item.scenario : '',
    invalid: !Object.hasOwn(chartLabels, type) || (mode !== '' && !Object.hasOwn(modeLabels, mode))
  };
}

import type { RouteMeta } from 'vue-router';
import ElegantVueRouter from '@elegant-router/vue/vite';
import type { RouteKey } from '@elegant-router/types';

const legacyRoutePaths: Record<string, string> = {
  commercial_characters: '/characters',
  commercial_membership: '/membership',
  commercial_orders: '/orders',
  commercial_refunds: '/refunds',
  commercial_reports: '/reports',
  content_files: '/files-admin',
  content_knowledge: '/knowledge-admin',
  content_literature: '/literature-admin',
  'content_presentation-templates': '/presentation-templates-admin',
  content_teams: '/teams-admin',
  content_templates: '/templates-admin',
  customer_announcements: '/announcements',
  customer_tickets: '/tickets',
  generation_jobs: '/generation-jobs',
  governance_admins: '/admins',
  'governance_audit-logs': '/audit-logs',
  'governance_service-status': '/service-status',
  'governance_system-configs': '/system-configs'
};

const routeMetaMap: Record<string, Partial<RouteMeta>> = {
  activities: { icon: 'mdi:gift-outline', order: 3, roles: ['R_SUPER', 'R_ACTIVITY'] },
  activities_overview: { icon: 'mdi:chart-timeline-variant', order: 1, roles: ['R_SUPER', 'R_ACTIVITY'] },
  activities_list: { icon: 'mdi:calendar-star', order: 2, roles: ['R_SUPER', 'R_ACTIVITY'] },
  activities_channels: { icon: 'mdi:qrcode', order: 3, roles: ['R_SUPER', 'R_ACTIVITY'] },
  activities_promoters: { icon: 'mdi:account-school-outline', order: 4, roles: ['R_SUPER', 'R_ACTIVITY'] },
  activities_records: { icon: 'mdi:clipboard-check-outline', order: 5, roles: ['R_SUPER', 'R_ACTIVITY'] },
  analytics: { icon: 'mdi:chart-box-outline', order: 2, roles: ['R_SUPER', 'R_ADMIN'] },
  'content_outline-references': {
    icon: 'mdi:format-list-numbered',
    order: 7,
    roles: ['R_SUPER', 'R_ADMIN'],
    hideInMenu: true
  },
  'content_writing-materials': { icon: 'mdi:notebook-edit-outline', order: 8, roles: ['R_SUPER', 'R_ADMIN'] },
  content_templates: { icon: 'mdi:file-document-edit-outline', order: 5, roles: ['R_SUPER', 'R_ADMIN'] },
  commercial: { icon: 'mdi:cash-multiple', order: 3, roles: ['R_SUPER', 'R_ADMIN'] },
  commercial_membership: { icon: 'mdi:card-account-details-star-outline', order: 1, roles: ['R_SUPER', 'R_ADMIN'] },
  commercial_orders: { icon: 'mdi:receipt-text-outline', order: 2, roles: ['R_SUPER', 'R_ADMIN'] },
  commercial_refunds: { icon: 'mdi:cash-refund', order: 3, roles: ['R_SUPER', 'R_ADMIN'] },
  commercial_characters: { icon: 'mdi:text-box-check-outline', order: 4, roles: ['R_SUPER', 'R_ADMIN'] },
  commercial_reports: { icon: 'mdi:chart-line', order: 5, roles: ['R_SUPER', 'R_ADMIN'] },
  content: { icon: 'mdi:archive-outline', order: 4, roles: ['R_SUPER', 'R_ADMIN'] },
  content_files: { icon: 'mdi:file-document-multiple-outline', order: 1, roles: ['R_SUPER', 'R_ADMIN'] },
  content_knowledge: { icon: 'mdi:book-open-page-variant-outline', order: 2, roles: ['R_SUPER', 'R_ADMIN'] },
  content_literature: { icon: 'mdi:bookshelf', order: 3, roles: ['R_SUPER', 'R_ADMIN'] },
  'content_presentation-templates': { icon: 'mdi:presentation', order: 6, roles: ['R_SUPER', 'R_ADMIN'] },
  content_teams: { icon: 'mdi:account-group-outline', order: 4, roles: ['R_SUPER', 'R_ADMIN'] },
  generation: { icon: 'mdi:robot-outline', order: 5, roles: ['R_SUPER', 'R_ADMIN'] },
  generation_jobs: { icon: 'mdi:progress-wrench', order: 1, roles: ['R_SUPER', 'R_ADMIN'] },
  customer: { icon: 'mdi:face-agent', order: 6, roles: ['R_SUPER', 'R_ADMIN'] },
  customer_tickets: { icon: 'mdi:ticket-confirmation-outline', order: 1, roles: ['R_SUPER', 'R_ADMIN'] },
  customer_announcements: { icon: 'mdi:bullhorn-outline', order: 2, roles: ['R_SUPER', 'R_ADMIN'] },
  governance: { icon: 'mdi:shield-crown-outline', order: 90, roles: ['R_SUPER', 'R_ADMIN'] },
  governance_admins: { icon: 'mdi:shield-account-outline', order: 1, roles: ['R_SUPER'] },
  'governance_audit-logs': { icon: 'mdi:clipboard-text-clock-outline', order: 2, roles: ['R_SUPER'] },
  'governance_system-configs': { icon: 'mdi:tune-variant', order: 3, roles: ['R_SUPER'] },
  'governance_model-routing': { icon: 'mdi:source-branch', order: 4, roles: ['R_SUPER'] },
  'governance_writing-models': { icon: 'mdi:playlist-edit', order: 5, roles: ['R_SUPER'] },
  'governance_academic-skills': { icon: 'mdi:book-cog-outline', order: 6, roles: ['R_SUPER'], hideInMenu: true },
  'governance_writing-styles': { icon: 'mdi:feather', order: 7, roles: ['R_SUPER'], hideInMenu: true },
  'governance_service-status': { icon: 'mdi:server-network-outline', order: 4, roles: ['R_SUPER', 'R_ADMIN'] },
  'user-center': { hideInMenu: true }
};

export function setupElegantRouter() {
  return ElegantVueRouter({
    layouts: {
      base: 'src/layouts/base-layout/index.vue',
      blank: 'src/layouts/blank-layout/index.vue'
    },
    routePathTransformer(routeName, routePath) {
      const key = routeName as RouteKey;

      if (key === 'login') {
        const modules: UnionKey.LoginModule[] = ['pwd-login', 'code-login', 'register', 'reset-pwd', 'bind-wechat'];

        const moduleReg = modules.join('|');

        return `/login/:module(${moduleReg})?`;
      }

      return legacyRoutePaths[routeName] ?? routePath;
    },
    onRouteMetaGen(routeName) {
      const key = routeName as RouteKey;

      const constantRoutes: RouteKey[] = ['login', '403', '404', '500'];

      const meta: Partial<RouteMeta> = {
        title: key,
        i18nKey: `route.${key}` as App.I18n.I18nKey
      };

      if (constantRoutes.includes(key)) {
        meta.constant = true;
      }

      Object.assign(meta, routeMetaMap[routeName]);

      return meta;
    }
  });
}

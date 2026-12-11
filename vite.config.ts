import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { setupVitePlugins } from './build/plugins';
import { createViteProxy, getBuildTime } from './build/config';

export default defineConfig(configEnv => {
  const viteEnv = loadEnv(configEnv.mode, process.cwd()) as unknown as Env.ImportMeta;

  const buildTime = getBuildTime();

  const enableProxy = configEnv.command === 'serve' && !configEnv.isPreview;

  return {
    base: viteEnv.VITE_BASE_URL,
    resolve: {
      alias: {
        '~': fileURLToPath(new URL('./', import.meta.url)),
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler',
          additionalData: `@use "@/styles/scss/global.scss" as *;`
        }
      }
    },
    plugins: setupVitePlugins(viteEnv, buildTime),
    define: {
      BUILD_TIME: JSON.stringify(buildTime)
    },
    server: {
      host: '0.0.0.0',
      port: 9527,
      open: true,
      proxy: createViteProxy(viteEnv, enableProxy)
    },
    preview: {
      port: 9725
    },
    esbuild:
      configEnv.command === 'build'
        ? {
            drop: ['console', 'debugger']
          }
        : undefined,
    build: {
      reportCompressedSize: false,
      sourcemap: false,
      rollupOptions: {
        output: {
          chunkFileNames: 'assets/c-[hash].js',
          entryFileNames: 'assets/e-[hash].js',
          assetFileNames: 'assets/a-[hash][extname]',
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/echarts/') || id.includes('/zrender/')) {
              return 'vendor-echarts';
            }
            if (
              id.includes('/vue/') ||
              id.includes('/@vue/') ||
              id.includes('/vue-router/') ||
              id.includes('/pinia/') ||
              id.includes('/vue-i18n/') ||
              id.includes('/@intlify/')
            ) {
              return 'vendor-vue';
            }
            if (id.includes('/@iconify/')) {
              return 'vendor-icons';
            }
            if (
              id.includes('/@vueuse/') ||
              id.includes('/dayjs/') ||
              id.includes('/axios/') ||
              id.includes('/defu/') ||
              id.includes('/tailwind-merge/') ||
              id.includes('/nprogress/') ||
              id.includes('/crypto-js/') ||
              id.includes('/json5/') ||
              id.includes('/colord/') ||
              id.includes('/@better-scroll/') ||
              id.includes('/async-validator/')
            ) {
              return 'vendor-utils';
            }
            return undefined;
          }
        }
      },
      commonjsOptions: {
        ignoreTryCatch: false
      }
    }
  };
});

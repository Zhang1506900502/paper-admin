import type { AxiosResponse } from 'axios';
import { BACKEND_ERROR_CODE, createFlatRequest } from '@sa/axios';
import { useAuthStore } from '@/store/modules/auth';
import { getServiceBaseURL } from '@/utils/service';
import { $t } from '@/locales';
import { getAuthorization, handleExpiredRequest, showErrorMsg } from './shared';
import type { RequestInstanceState } from './type';

const isHttpProxy = import.meta.env.DEV && import.meta.env.VITE_HTTP_PROXY === 'Y';
const { baseURL } = getServiceBaseURL(import.meta.env, isHttpProxy);

const ABSOLUTE_OR_PROTOCOL_REL_RE = /^(?:[a-z][a-z\d+\-.]*:|\/\/|\/\\)/i;

function resolveAllowedApiOrigins(configuredBaseURL?: string): Set<string> {
  const origins = new Set<string>();
  const pageOrigin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : '';
  if (pageOrigin) {
    origins.add(pageOrigin);
  }
  if (configuredBaseURL) {
    try {
      const parsed = new URL(configuredBaseURL, pageOrigin || undefined);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        origins.add(parsed.origin);
      }
    } catch {
      // ignore invalid baseURL
    }
  }
  return origins;
}

const allowedApiOrigins = resolveAllowedApiOrigins(baseURL);

function shouldAttachAuthorization(config: { url?: string; baseURL?: string }): boolean {
  const rawUrl = typeof config.url === 'string' ? config.url.trim() : '';
  const effectiveBase = typeof config.baseURL === 'string' ? config.baseURL.trim() : baseURL;
  const pageOrigin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : '';

  if (rawUrl && ABSOLUTE_OR_PROTOCOL_REL_RE.test(rawUrl)) {
    try {
      const target = new URL(rawUrl, pageOrigin || undefined);
      return (target.protocol === 'http:' || target.protocol === 'https:') && allowedApiOrigins.has(target.origin);
    } catch {
      return false;
    }
  }

  if (effectiveBase && ABSOLUTE_OR_PROTOCOL_REL_RE.test(effectiveBase)) {
    try {
      const targetBase = new URL(effectiveBase, pageOrigin || undefined);
      return (
        (targetBase.protocol === 'http:' || targetBase.protocol === 'https:') &&
        allowedApiOrigins.has(targetBase.origin)
      );
    } catch {
      return false;
    }
  }

  return true;
}

export const request = createFlatRequest(
  {
    baseURL
  },
  {
    defaultState: {
      errMsgStack: [],
      refreshTokenPromise: null
    } as RequestInstanceState,
    transform(response: AxiosResponse<App.Service.Response<any>>) {
      return response.data.data;
    },
    async onRequest(config) {
      if (shouldAttachAuthorization(config)) {
        const Authorization = getAuthorization();
        if (Authorization) {
          Object.assign(config.headers, { Authorization });
        }
      } else if (config.headers) {
        if (typeof config.headers.delete === 'function') {
          config.headers.delete('Authorization');
        } else {
          delete (config.headers as Record<string, unknown>).Authorization;
          delete (config.headers as Record<string, unknown>).authorization;
        }
      }

      return config;
    },
    isBackendSuccess(response) {
      // when the backend response code is "0000"(default), it means the request is success
      // to change this logic by yourself, you can modify the `VITE_SERVICE_SUCCESS_CODE` in `.env` file
      return String(response.data.code) === import.meta.env.VITE_SERVICE_SUCCESS_CODE;
    },
    async onBackendFail(response, instance) {
      const authStore = useAuthStore();
      const responseCode = String(response.data.code);

      function handleLogout() {
        authStore.resetStore();
      }

      function logoutAndCleanup() {
        handleLogout();
        window.removeEventListener('beforeunload', handleLogout);

        request.state.errMsgStack = request.state.errMsgStack.filter(msg => msg !== response.data.msg);
      }

      // when the backend response code is in `logoutCodes`, it means the user will be logged out and redirected to login page
      const logoutCodes = import.meta.env.VITE_SERVICE_LOGOUT_CODES?.split(',') || [];
      if (logoutCodes.includes(responseCode)) {
        handleLogout();
        return null;
      }

      // when the backend response code is in `modalLogoutCodes`, it means the user will be logged out by displaying a modal
      const modalLogoutCodes = import.meta.env.VITE_SERVICE_MODAL_LOGOUT_CODES?.split(',') || [];
      if (modalLogoutCodes.includes(responseCode) && !request.state.errMsgStack?.includes(response.data.msg)) {
        request.state.errMsgStack = [...(request.state.errMsgStack || []), response.data.msg];

        // prevent the user from refreshing the page
        window.addEventListener('beforeunload', handleLogout);

        window.$dialog?.error({
          title: $t('common.error'),
          content: response.data.msg,
          positiveText: $t('common.confirm'),
          maskClosable: false,
          closeOnEsc: false,
          onPositiveClick() {
            logoutAndCleanup();
          },
          onClose() {
            logoutAndCleanup();
          }
        });

        return null;
      }

      // when the backend response code is in `expiredTokenCodes`, it means the token is expired, and refresh token
      // the api `refreshToken` can not return error code in `expiredTokenCodes`, otherwise it will be a dead loop, should return `logoutCodes` or `modalLogoutCodes`
      const expiredTokenCodes = import.meta.env.VITE_SERVICE_EXPIRED_TOKEN_CODES?.split(',') || [];
      if (expiredTokenCodes.includes(responseCode)) {
        const success = await handleExpiredRequest(request.state);
        if (success) {
          if (shouldAttachAuthorization(response.config)) {
            const Authorization = getAuthorization();
            if (Authorization) {
              Object.assign(response.config.headers, { Authorization });
            }
          }

          return instance.request(response.config) as Promise<AxiosResponse>;
        }
      }

      return null;
    },
    onError(error) {
      // when the request is fail, you can show error message

      let message = error.message;
      let backendErrorCode = '';

      // get backend error message and code
      if (error.code === BACKEND_ERROR_CODE) {
        message = error.response?.data?.msg || message;
        backendErrorCode = String(error.response?.data?.code || '');
      }

      // the error message is displayed in the modal
      const modalLogoutCodes = import.meta.env.VITE_SERVICE_MODAL_LOGOUT_CODES?.split(',') || [];
      if (modalLogoutCodes.includes(backendErrorCode)) {
        return;
      }

      // when the token is expired, refresh token and retry request, so no need to show error message
      const expiredTokenCodes = import.meta.env.VITE_SERVICE_EXPIRED_TOKEN_CODES?.split(',') || [];
      if (expiredTokenCodes.includes(backendErrorCode)) {
        return;
      }

      showErrorMsg(request.state, message);
    }
  }
);

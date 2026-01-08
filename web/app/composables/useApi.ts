// web/composables/useApi.ts
export const useApi = () => {
  const token = useCookie('auth_token');
  const toast = useToast();

  const fetchApi = async (endpoint: string, options: any = {}) => {
    // 1. 自动处理 Headers
    const headers: any = {
      ...options.headers
    };

    if (token.value) {
      headers['Authorization'] = `Bearer ${token.value}`;
    }

    const url = endpoint.startsWith('/api') ? endpoint : `/api${endpoint}`;

    try {
      return await $fetch(url, { ...options, headers });
    } catch (error: any) {
      // 4. 更好的错误提示
      console.error('[API Error]', error);
      // 如果后端返回了具体的错误信息 (error.data.error)，就显示它
      const msg = error.data?.error || error.message || '请求失败';

      // 只有非 401 错误才弹窗，避免登录失效时弹窗轰炸
      if (error.response?.status !== 401) {
        toast.add({ title: '错误', description: msg, color: 'error' });
      }
      throw error;
    }
  }
  return { fetchApi };
}

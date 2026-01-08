export default defineNuxtRouteMiddleware((to, from) => {
  const token = useCookie('auth_token');

  // 如果没有 Token 且不是去登录页 -> 强制去登录页
  if (!token.value && to.path !== '/login') {
    return navigateTo('/login');
  }

  // 如果有 Token 且要去登录页 -> 强制去首页
  if (token.value && to.path === '/login') {
    return navigateTo('/');
  }
});

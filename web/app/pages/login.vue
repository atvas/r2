<template>
  <div class="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100 p-4">

    <div class="w-full max-w-[480px]">
      <div class="text-center mb-6">
        <div class="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-black text-white shadow-lg shadow-indigo-500/20 mb-3">
          <UIcon name="i-heroicons-chat-bubble-left-right" class="text-2xl" />
        </div>
        <h1 class="text-xl font-bold text-slate-800 tracking-tight">欢迎回来</h1>
        <p class="text-slate-400 text-xs mt-1.5">登录您的账号以继续</p>
      </div>

      <!-- 卡片主体：更紧凑的圆角和内边距 -->
      <div class="bg-white border border-slate-100 rounded-2xl px-8 py-10 shadow-xl shadow-slate-200/40">
        <UForm :state="form" @submit="handleLogin" class="space-y-4">
          <UFormField label="邮箱" name="email" :ui="{ label: 'text-slate-500 text-xs font-medium mb-1' }">
            <UInput
              v-model="form.email"
              type="email"
              icon="i-heroicons-envelope"
              size="lg"
              placeholder="name@example.com"
              class="w-full"
              :ui="{
                rounded: 'rounded-lg',
                size: { lg: 'text-sm h-10' },
                color: { white: { outline: 'shadow-none bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 ring-1 ring-slate-200 transition-all' } }
              }"
              autofocus
            />
          </UFormField>

          <UFormField label="密码" name="password" :ui="{ label: 'text-slate-500 text-xs font-medium mb-1' }">
            <UInput
              v-model="form.password"
              type="password"
              icon="i-heroicons-lock-closed"
              size="lg"
              placeholder="请输入密码"
              class="w-full"
              :ui="{
                rounded: 'rounded-lg',
                size: { lg: 'text-sm h-10' },
                color: { white: { outline: 'shadow-none bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 ring-1 ring-slate-200 transition-all' } }
              }"
            />
          </UFormField>

          <!-- 登录按钮：高度减小，更精致 -->
          <UButton
            type="submit"
            block
            size="lg"
            color="neutral"
            :loading="loading"
            class="mt-2 font-semibold rounded-lg shadow-md shadow-indigo-500/10 hover:shadow-indigo-500/20 transition-all active:scale-[0.98] h-10 text-sm"
          >
            登录
          </UButton>
        </UForm>
      </div>

      <!-- 底部链接 -->
      <div class="text-center mt-6">
        <p class="text-slate-400 text-xs">
          还没有账号？
          <NuxtLink to="/register" class="text-indigo-600 font-semibold hover:text-indigo-700 hover:underline transition-colors ml-0.5">
            立即注册
          </NuxtLink>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const chatStore = useChatStore();
const authStore = useAuthStore();
const router = useRouter();
const toast = useToast();

const loading = ref(false);
const form = reactive({ email: '', password: '' });

/**
 * 登录操作
 */
const handleLogin = async () => {
  if (!form.email || !form.password) {
    toast.add({ title: '请输入完整信息', color: 'warning' });
    return;
  }
  loading.value = true;
  const success = await authStore.login(form);
  loading.value = false;

  console.log(success)
  if (success) {
    chatStore.connectInboxWS()
    await router.push('/');
  }
};
</script>

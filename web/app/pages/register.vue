<template>
  <div class="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100 p-4">

    <div class="w-full max-w-[480px]">
      <div class="text-center mb-6">
        <div class="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white border border-slate-100 text-slate-700 shadow-sm mb-3">
          <UIcon name="i-heroicons-user-plus" class="text-2xl" />
        </div>
        <h1 class="text-xl font-bold text-slate-800 tracking-tight">创建账号</h1>
        <p class="text-slate-400 text-xs mt-1.5">加入我们，开始畅聊</p>
      </div>

      <div class="bg-white border border-slate-100 rounded-2xl px-8 py-10 shadow-xl shadow-slate-200/40">
        <UForm :state="form" @submit="handleRegister" class="space-y-4">
          <UFormField label="用户名" name="username" :ui="{ label: 'text-slate-500 text-xs font-medium mb-1' }">
            <UInput
              v-model="form.username"
              icon="i-heroicons-user"
              size="lg"
              placeholder="用户名"
              class="w-full"
              :ui="{
                rounded: 'rounded-lg',
                size: { lg: 'text-sm h-10' },
                color: { white: { outline: 'shadow-none bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 ring-1 ring-slate-200 transition-all' } }
              }"
              autofocus
            />
          </UFormField>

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
            />
          </UFormField>

          <UFormField label="密码" name="password" :ui="{ label: 'text-slate-500 text-xs font-medium mb-1' }">
            <UInput
              v-model="form.password"
              type="password"
              icon="i-heroicons-lock-closed"
              size="lg"
              placeholder="密码..."
              class="w-full"
              :ui="{
                rounded: 'rounded-lg',
                size: { lg: 'text-sm h-10' },
                color: { white: { outline: 'shadow-none bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 ring-1 ring-slate-200 transition-all' } },

              }"
            />
          </UFormField>

          <!-- 注册按钮 -->
          <UButton
            type="submit"
            block
            size="lg"
            color="neutral"
            :loading="loading"
            class="mt-2 font-semibold rounded-lg shadow-lg shadow-slate-200 hover:shadow-slate-300 transition-all active:scale-[0.98] h-10 text-sm cursor-pointer"
          >
            注册
          </UButton>
        </UForm>
      </div>

      <div class="text-center mt-6">
        <p class="text-slate-400 text-xs">
          已经有账号了？
          <NuxtLink to="/login" class="text-indigo-600 font-semibold hover:text-indigo-700 hover:underline transition-colors ml-0.5">
            直接登录
          </NuxtLink>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const authStore = useAuthStore();
const router = useRouter();
const toast = useToast();

const loading = ref(false);
const form = reactive({ email: '', username: '', password: '' });

/**
 * 用户注册
 */
const handleRegister = async () => {
  if (!form.username || !form.email || !form.password) {
    toast.add({ title: '请填写所有字段', color: 'warning', duration: 1000 });
    return;
  }

  loading.value = true;
  const success = await authStore.register(form);
  loading.value = false;

  if (success) {
    toast.add({ title: '注册成功', description: '跳转登录中...', icon: 'i-heroicons-check-circle', color: 'success' });
    setTimeout(() => {
      router.push({ path: '/login', query: { email: form.email } });
    }, 800);
  }
};
</script>

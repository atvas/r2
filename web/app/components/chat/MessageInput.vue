<template>
  <div class="p-4 bg-white border-t border-gray-200 shrink-0">
    <form @submit.prevent="send" class="flex gap-2 items-center">
      <!-- 上传按钮 -->
      <UButton icon="i-heroicons-photo" color="primary" variant="ghost" @click="fileInput?.click()" :loading="uploading" />
      <input type="file" ref="fileInput" accept="image/*" class="hidden" @change="handleFileChange">
      <!-- 输入框 -->
        <UInput v-model="text" @paste="handlePaste"
              placeholder="输入消息..."
              :disabled="!chatStore.wsConnected"
              class="flex-1"
              size="lg" :ui="{ icon: { trailing: { pointer: '' } } }">
        <UButton slot="trailing" type="submit" :disabled="!text.trim()" color="primary" variant="ghost" icon="i-heroicons-paper-airplane" size="xl" @click="send"  />
      </UInput>
    </form>
  </div>
</template>
<script setup lang="ts">
const chatStore = useChatStore();
const text = ref('');
const fileInput = ref<HTMLInputElement|null>(null);
const uploading = ref(false);

/**
 * 发送信息
 */
const send = () => {
  if(!text.value.trim()) return;
  chatStore.sendMessage(text.value);
  text.value = '';
}

/**
 * 上传图片
 * @param file
 */
const uploadFile = async (file: File) => {
  if(!file) return;
  uploading.value = true;
  const formData = new FormData();
  formData.append('file', file);
  try {
    const res: any = await $fetch('/files/upload', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer 4d3xsY4dwHycOgcD90HsvussA7vxhaVU' },
      body: formData
    });
    if(res.url) chatStore.sendMessage(res.url);
  } catch(e) { /* error handled in api */ }
  finally { uploading.value = false; }
}

/**
 * 图片上传触发
 * @param e
 */
const handleFileChange = (e: any) => {
  uploadFile(e.target.files[0]);
  e.target.value = '';
}

/**
 * 处理图片粘贴事件
 * @param e
 */
const handlePaste = (e: ClipboardEvent) => {
  const items = e.clipboardData?.items;
  if(items) {
    for (const item of items) {
      if(item.kind === 'file' && item.type.startsWith('image/')) {
        e.preventDefault();
        uploadFile(item.getAsFile() as File);
        return;
      }
    }
  }
}
</script>

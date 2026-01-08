<template>
  <div class="flex-1 flex flex-col bg-slate-50/50 relative min-w-0 h-full">
    <!-- 1. Header -->
    <div class="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200 flex items-center px-6 justify-between shrink-0 z-10">
      <div class="flex items-center gap-3">
        <h2 class="font-bold text-slate-800 text-lg line-clamp-1">{{ chatStore.currentRoom?.name }}</h2>
        <UBadge v-if="isGroupChat" color="secondary" variant="subtle" size="sm">
          GROUP
        </UBadge>
<!--        <UBadge v-if="chatStore.wsConnected" color="success" variant="subtle" size="sm" class="gap-1 pl-1 rounded-full">-->
<!--          <span class="relative flex h-2 w-2">-->
<!--            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>-->
<!--            <span class="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>-->
<!--          </span>-->
<!--          实时-->
<!--        </UBadge>-->
        <UBadge v-if="!chatStore.wsConnected" color="error" variant="subtle" size="sm">离线</UBadge>

      </div>
      <UButton icon="i-heroicons-x-mark-20-solid" color="neutral" variant="ghost" class="cursor-pointer"  @click="chatStore.leaveRoom()" />
    </div>

    <!-- 2. Messages Area -->
    <div class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 relative" ref="container" @scroll="handleScroll">

<!--      <div v-if="!isReady || chatStore.isLoadingHistory"-->
<!--           class="absolute inset-0 z-50 bg-slate-50 flex items-center justify-center transition-opacity duration-300"-->
<!--           :class="{ 'opacity-0 pointer-events-none': isReady && !chatStore.isLoadingHistory }">-->
<!--        <div class="flex flex-col items-center gap-3">-->
<!--          <UIcon name="i-heroicons-arrow-path" class="animate-spin text-black/40 text-xl" />-->
<!--          <span class="text-[10px] text-slate-400 font-medium tracking-wide">加载消息中...</span>-->
<!--        </div>-->
<!--      </div>-->

      <!-- Loading Indicator -->
      <div v-if="chatStore.isLoadingHistory && isReady" class="flex justify-center py-2 shrink-0">
        <UIcon name="i-heroicons-arrow-path" class="animate-spin text-slate-400 text-lg" />
      </div>

      <div v-else-if="!chatStore.hasMore && chatStore.messages.length > 0" class="text-center text-[10px] text-slate-300 py-2 shrink-0">
        没有更多消息了
      </div>

      <!-- Empty State -->
      <div v-if="chatStore.messages.length === 0 && !chatStore.isLoadingHistory" class="h-full flex flex-col items-center justify-center text-slate-400 opacity-50">
        <UIcon name="i-heroicons-chat-bubble-oval-left" class="text-6xl mb-2" />
        <p>开始聊天吧</p>
      </div>

      <div v-for="(msg, index) in chatStore.messages" :key="msg.id"
           class="flex gap-3"
           :class="msg.senderId === authStore.user?.id ? 'flex-row-reverse' : 'flex-row'">
        <!-- Avatar -->
        <div class="shrink-0 flex flex-col items-center mt-[-10px]">
          <div v-if="isGroupChat && msg.senderId !== authStore.user?.id"
               class="text-[10px] text-slate-400 mb-1 max-w-[48px] truncate text-center leading-tight">
            {{ msg.senderName }}
          </div>
          <UAvatar :alt="msg.senderName?.charAt(0).toUpperCase()" size="lg"
                   :class="msg.senderId === authStore.user?.id ? 'bg-[#2755cc] text-white' : 'bg-slate-200 text-slate-600'"  :ui="{ fallback: msg.senderId === authStore.user?.id ? 'text-white text-sm' : 'text-[#62748e] text-sm' }" />
        </div>

        <!-- Content -->
        <div class="flex flex-col max-w-[85%] sm:max-w-[70%]" :class="msg.senderId === authStore.user?.id ? 'items-end' : 'items-start'">
          <div class="group relative flex flex-col" :class="msg.senderId === authStore.user?.id ? 'items-end' : 'items-start'">

            <!-- Bubble -->
            <div class="relative text-[15px] leading-relaxed shadow-sm break-words transition-all hover:shadow-md max-w-[400px]"
                 :class="[msg.senderId === authStore.user?.id
                      ? 'bg-[#d4e5ff] text-black rounded-2xl rounded-tr-sm'
                      : 'bg-white text-slate-700 border border-slate-100 rounded-2xl rounded-tl-sm' , !isImage(msg.content) && 'px-4 py-2.5']" >

              <template v-if="isImage(msg.content)">
                <img :src="msg.content" class="msg-image bg-black/5 min-w-[100px] min-h-[100px] max-w-full rounded-lg cursor-pointer" loading="lazy" @click="previewUrl = msg.content" alt=""  @load="scrollToBottomSafe()" >
              </template>
              <template v-else>{{ msg.content }}</template>
            </div>

            <div class="absolute top-full mt-1 text-[10px] text-slate-400 opacity-0 transition-opacity duration-200 group-hover:opacity-100 select-none whitespace-nowrap px-1 z-10"
                 :class="msg.senderId === authStore.user?.id ? 'right-0' : 'left-0'">
              {{ formatTime(msg.createdAt) }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 3. Input Area -->
    <div class="p-4 bg-white border-t border-slate-200 shrink-0 z-20">
      <div class="flex items-end gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition-all shadow-inner relative">

        <div v-if="uploading" class="absolute inset-0 bg-white/50 backdrop-blur-sm z-10 flex items-center justify-center rounded-2xl">
          <UIcon name="i-heroicons-arrow-path" class="animate-spin text-indigo-500 text-xl" />
        </div>

        <UButton icon="i-heroicons-photo" color="neutral" variant="ghost" class="rounded-xl text-slate-400 hover:text-indigo-500" @click="fileInput?.click()" />
        <input type="file" ref="fileInput" accept="image/*" class="hidden" @change="handleFileChange">

        <textarea v-model="text" rows="1" @keydown.enter.prevent="send" @paste="handlePaste"
                  placeholder="输入消息... (支持 Ctrl+V 粘贴图片)"
                  class="flex-1 bg-transparent border-none outline-none py-2 text-sm text-slate-700 placeholder:text-slate-400 resize-none max-h-32 scrollbar-hide"
                  style="min-height: 24px;"
                  @input="autoResize"></textarea>

        <UButton :disabled="!text.trim() && !uploading" color="neutral" variant="solid" icon="i-heroicons-paper-airplane" size="lg" class="rounded-xl transition-transform active:scale-95" @click="send" />
      </div>
    </div>

    <!-- Preview Modal -->
    <Teleport to="body">
      <div v-if="!!previewUrl" class="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" @click="previewUrl = ''">
        <div class="relative max-w-[1000px] max-h-full group" @click.stop>
          <img :src="previewUrl" class="max-w-full max-h-[90vh] rounded-lg shadow-2xl object-contain animate-in zoom-in-95 duration-200"  alt=""/>
          <a :href="previewUrl" download target="_blank" class="absolute text-sm bottom-6 right-6 bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-full backdrop-blur-md opacity-0 group-hover:opacity-100 transition flex items-center gap-2">
            <UIcon name="i-heroicons-arrow-down-tray" /> 下载
          </a>
          <button class="absolute -top-12 -right-12 text-white/50 hover:text-white transition text-3xl cursor-pointer" @click="previewUrl = ''">
            <UIcon name="i-heroicons-x-mark" />
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
  const authStore = useAuthStore();
  const chatStore = useChatStore();
  const { formatTime } = useTime();
  const container = ref<HTMLElement|null>(null);
  const text = ref('');
  const fileInput = ref<HTMLInputElement|null>(null);
  const uploading = ref(false);
  const previewUrl = ref('');
  const isReady = ref(false);
  const isGroupChat = computed(() => chatStore.currentRoom?.type === 'GROUP');
  const { scrollToBottomSafe, scrollToBottomIfNew } = useAutoScroll(container);



  /**
   * 是否为图片
   * @param c
   */
  const isImage = (c: string) => c && (c.match(/\.(jpeg|jpg|gif|png|webp|bmp)$/i) || c.startsWith('http') && c.includes('/images/'));
  const autoResize = (e: any) => {
    e.target.style.height = 'auto';
    e.target.style.height = e.target.scrollHeight + 'px';
  };

  /**
   * 滚动加载 + 防重复
   */
  const handleScroll = async () => {
    if (!container.value || chatStore.isLoadingHistory) return;

    if (container.value.scrollTop < 20 && chatStore.hasMore) {
      const oldHeight = container.value.scrollHeight;
      const oldTop = container.value.scrollTop;
      await chatStore.loadMore();

      await nextTick(() => {
        if (container.value) {
          const newHeight = container.value.scrollHeight;
          if (newHeight !== oldHeight) {
            container.value.scrollTop = newHeight - oldHeight + oldTop;
          } else {
            // 强制脱离顶部区域防止死锁
            if (container.value.scrollTop < 5) container.value.scrollTop = 10;
          }
        }
      });
    }
  }

  /**
   * 发消息
   */
  const send = () => {
    if(text.value.trim()) {
      chatStore.sendMessage(text.value);
      text.value = '';
      setTimeout(() => { const ta = document.querySelector('textarea'); if(ta) ta.style.height = 'auto'; }, 0);
    }
  };

  /**
   * 上传图片
   */
  const uploadFile = async (file: File) => {
    if(!file) return;
    if(!file.type.startsWith('image/')) {
      alert('只能上传图片');
      return;
    }
    uploading.value = true;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res: any = await $fetch('/api/files/upload', {
        method: 'POST',
        body: formData,
        headers: { 'Authorization': `Bearer ${authStore.token}` }
      });
      const url = res.data?.url || res.url;
      if(url) chatStore.sendMessage(url,'IMAGE');
    }
    catch(e) { console.error(e); alert('上传失败'); }
    finally { uploading.value = false; }
  }

  /**
   * 触发上传图片
   * @param e
   */
  const handleFileChange = (e: any) => {
    uploadFile(e.target.files[0]); e.target.value = '';
  }

  /**
   * 处理粘贴事件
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

  /**
   * 监听消息接收 触发滚动事件
   */
  watch(() => chatStore.currentRoom?.id, () => {
    isReady.value = false;
  });

  /**
   * 监听向上滚动加载历史消息
   */
  watch(
    [() => chatStore.messages.length, () => chatStore.isLoadingHistory],
    ([newLen, loading], [oldLen, oldLoading]) => {
      if (!loading && !isReady.value) {
        nextTick(() => {
          scrollToBottomSafe(true);
          setTimeout(() => isReady.value = true, 100);
        });
      }

      // 场景2: 在房间内，收到新消息 (普通聊天)
      if (isReady.value && newLen > (oldLen || 0) && !loading) {
        scrollToBottomIfNew();
      }
    }
  );
</script>

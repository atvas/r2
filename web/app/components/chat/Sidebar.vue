<template>
  <div class="w-80 bg-white border-r border-slate-200 flex flex-col h-full shrink-0 z-10 md:flex">

    <!-- Header -->
    <div class="p-4 border-b border-slate-100 flex justify-between items-center bg-white/80 backdrop-blur sticky top-0 z-20">
      <div class="flex items-center gap-[16px]">
       <div class="relative">
         <UAvatar :alt="authStore.user?.username" size="md" class="ring-2 ring-indigo-50 bg-[#0055cc] text-white" :ui="{ fallback: 'text-white' }"  />
         <span class=" absolute bottom-0 right-0 flex h-2 w-2">
           <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
           <span class="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
         </span>
       </div>
        <div class="flex flex-col gap-[4px]">
          <div class="font-bold text-sm leading-1">{{ authStore.user?.username }}</div>
        </div>
      </div>
      <div class="flex gap-1">
        <UButton icon="i-heroicons-arrow-right-start-on-rectangle" color="neutral" variant="ghost" @click="authStore.logout" title="退出" />
      </div>
    </div>

    <!-- Tabs -->
    <div class="px-3 pt-3 pb-1">
      <div class="bg-slate-100 p-1 rounded-xl flex">
        <button v-for="t in ['messages', 'contacts']" :key="t"
                @click="activeTab = t"
                class="flex-1 py-1.5 text-xs font-medium rounded-lg transition-all duration-200 flex items-center justify-center gap-1.5"
                :class="activeTab === t ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'">
          <UIcon :name="t === 'messages' ? 'i-heroicons-chat-bubble-left-right' : 'i-heroicons-users'" class="text-sm" />
          {{ t === 'messages' ? '消息' : '好友' }}
        </button>
      </div>
    </div>

    <!-- 1. 会话列表 -->
    <div v-if="activeTab === 'messages'" class="flex-1 overflow-y-auto px-2 pb-2 mt-2 space-y-1">

      <div v-if="chatStore.roomList.length === 0" class="text-center text-slate-400 text-xs py-10">
        暂无会话
      </div>

      <div v-for="room in chatStore.roomList" :key="room.id" @click="chatStore.enterRoom(room)"
           :class="[
                    'p-3 rounded-xl cursor-pointer flex items-center gap-3 border transition-all duration-200 group relative',
                    chatStore.currentRoom?.id === room.id ? 'bg-indigo-50 border-indigo-100' : 'border-transparent hover:bg-slate-50'
                 ]">
        <div class="relative shrink-0">

          <UAvatar :alt="room.name" size="md" :class="room.type === 'DIRECT' ? 'bg-slate-200 text-slate-600' : 'bg-indigo-100 text-indigo-600'" />
          <span v-if="room.unreadCount" class="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] text-white ring-2 ring-white">
              {{ room.unreadCount > 9 ? '9+' : room.unreadCount }}
          </span>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex justify-between items-baseline mb-0.5">
            <div class="font-medium text-sm text-slate-700 truncate group-hover:text-indigo-600 transition-colors flex items-center gap-2">
              <span>{{ room.name }}</span>
              <UBadge v-if="room.type == 'GROUP'" color="secondary" variant="subtle" size="sm" class="gap-1 px-[3px] py-[2px] text-[8px]">
                GROUP
              </UBadge>
            </div>
            <div class="text-[10px] text-slate-400 shrink-0">{{ formatTime(room.lastMessage?.time) }}</div>
          </div>
          <div class="text-xs text-slate-500 truncate h-4">{{ room.lastMessage?.type == 'IMAGE' ? '[图片]' :  (room.lastMessage?.content || '暂无消息') }}</div>
        </div>
      </div>
    </div>

    <!-- 2. 好友列表 (无搜索框) -->
    <div v-else class="flex-1 overflow-y-auto px-2 pb-2 mt-1 space-y-1">
      <div v-if="chatStore.contacts.length === 0" class="flex flex-col items-center justify-center py-12 text-slate-400">
        <UIcon name="i-heroicons-user-group" class="text-4xl mb-2 opacity-50" />
        <span class="text-xs">暂无好友</span>
      </div>

      <div v-for="user in chatStore.contacts" :key="user.id" @click="handleCreateDirectChat(user.id)"
           class="p-3 rounded-xl cursor-pointer flex items-center gap-3 hover:bg-slate-50 border border-transparent transition-all duration-200 group">
        <UAvatar :alt="user.username" size="md" class="bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100" />
        <div class="flex-1 min-w-0">
          <div class="font-medium text-sm text-slate-700 group-hover:text-indigo-600 transition-colors">{{ user.username }}</div>
          <div class="text-[10px] text-slate-400">ID: {{ user.id }}</div>
        </div>
        <UButton icon="i-heroicons-chat-bubble-oval-left" color="neutral" variant="ghost" size="xs" class="opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </div>

  </div>
</template>

<script setup lang="ts">
  const authStore = useAuthStore();
  const chatStore = useChatStore();
  const { formatTime } = useTime();
  const toast = useToast();

  const activeTab = ref('messages');
  const isAddOpen = ref(false);
  const addInput = ref('');
  const adding = ref(false);


  /**
   * 切换房间
   * @param userId
   */
  const handleCreateDirectChat = async (userId: string) => {
    await chatStore.createDirectChat(userId);
    activeTab.value = 'messages';
  };

  const handleAdd = async () => {
    if (!addInput.value.trim()) return;
    adding.value = true;
    try {
      await chatStore.addContact(addInput.value);
      toast.add({ title: '添加成功', color: 'success', icon: 'i-heroicons-check-circle' });
      isAddOpen.value = false;
      addInput.value = '';
      activeTab.value = 'contacts';
    } catch (e: any) {
      // 如果 chatStore 里已经 handle 了 error，这里可以省略，或者再次 toast
    } finally {
      adding.value = false;
    }
  };

  onMounted(() => {
    chatStore.fetchRooms();
    chatStore.fetchContacts();
  });
</script>

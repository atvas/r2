// web/stores/chat.ts
export const useChatStore = defineStore('chat', () => {
  const { fetchApi } = useApi();
  const authStore = useAuthStore();
  const token = computed(() => authStore.token);

  // State
  const roomList = ref<any[]>([]);
  const contacts = ref<any[]>([]);
  const currentRoom = ref<any>(null);
  const messages = ref<any[]>([]);
  const wsConnected = ref(false);

  // [分页控制]
  const hasMore = ref(true);
  const isLoadingHistory = ref(false);
  const nextCursor = ref<string | null>(null); // [新增] 存储后端返回的游标

  /**
   * 消息列表
   */
  const fetchRooms = async () => {
    try {
      const res: any = await fetchApi('/rooms/list');
      roomList.value = Array.isArray(res) ? res : (res.data || []);
    } catch (e) { console.error(e); }
  };

  /**
   * 好友列表
   */
  const fetchContacts = async () => {
    try {
      const res: any = await fetchApi('/friends/list');
      contacts.value = Array.isArray(res) ? res : (res.data || []);
    } catch (e) { console.error(e); }
  };

  /**
   * 添加好友
   * @param friendId
   */
  const addContact = async (friendId: string | number) => {
    await fetchApi('/friends/add', { method: 'POST', body: { friendId: friendId } });
    await fetchContacts();
    await fetchRooms();
  };

  /**
   * 创建房间（私聊）
   * @param contactId
   */
  const createDirectChat = async (contactId: string) => {
    try {
      const res: any = await fetchApi('/rooms/create', {
        method: 'POST',
        body: { type: 'DIRECT', memberIds: [Number(contactId)], name: '' }
      });
      await fetchRooms();
      const newId = res.data?.id || res.id;
      const room = roomList.value.find(r => r.id === newId);
      if(room) await enterRoom(room);
    } catch (e: any) { alert('创建失败: ' + (e.message || '未知错误')); }
  };

  /**
   * 进入房间
   * @param room
   */
  const enterRoom = async (room: any) => {
    if (currentRoom.value?.id === room.id) return;
    closeRoomWS();

    currentRoom.value = room;
    messages.value.length = 0;
    room.unreadCount = 0;

    hasMore.value = true;
    nextCursor.value = null;
    isLoadingHistory.value = false;

    await loadHistory(room.id);
    connectWs(room.id);
  };

  /**
   * 加载历史记录
   * @param roomId 房间 id
   * @param cursor 分页游标
   */
  const loadHistory = async (roomId: string, cursor?: string) => {
    if (isLoadingHistory.value) return;
    isLoadingHistory.value = true;

    try {
      const query = new URLSearchParams({ limit: '20' });
      if (cursor) query.append('cursor', cursor);
      const res: any = await fetchApi(`/rooms/${roomId}/messages?${query.toString()}`);

      const data = res.data || {};
      const newMessages = data.list || [];
      const pagination = data.pagination || {};

      // 1. 更新分页状态
      hasMore.value = !!pagination.hasMore;
      nextCursor.value = pagination.nextCursor || null;

      if (newMessages.length === 0) {
        isLoadingHistory.value = false;
        return;
      }

      // 2. 合并消息
      const combined = cursor ? [...newMessages, ...messages.value] : [...newMessages];

      // 3. 去重 + 排序 (按时间正序: 旧 -> 新)
      const unique = Array.from(new Map(combined.map(item => [item.id, item])).values());
      unique.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      messages.value = unique;

    } catch (e) {
      console.error("Load history failed:", e);
      hasMore.value = false; // 出错停止
    } finally {
      isLoadingHistory.value = false;
    }
  };

  /**
   * 加载更多
   */
  const loadMore = async () => {
    if (!currentRoom.value || !hasMore.value || isLoadingHistory.value) return;
    if (nextCursor.value) {
      await loadHistory(currentRoom.value.id, nextCursor.value);
    } else {
      console.warn("Has more but no cursor?");
      hasMore.value = false;
    }
  };

  /**
   * 退出房间
   */
  const leaveRoom = () => {
    if (!currentRoom.value) return;

    closeRoomWS();
    currentRoom.value = null;
    messages.value.length = 0;

    hasMore.value = true;
    nextCursor.value = null;
    isLoadingHistory.value = false;
  };


  /**
   * 房间消息长链接
   */
  let ws : WebSocket | null = null
  let heartbeatInterval: any = null;
  let reconnectTimer : any = null;
  let reconnectAttempts = 0;
  // 1：建立消息长链接
  const connectWs = (roomId: string) => {
    closeRoomWS()
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = process.env.NODE_ENV === 'development' ? 'localhost:5173' : location.host;
    const wsUrl = `${protocol}//${host}/ws/room?roomId=${roomId}&token=${token.value}`;
    ws = new WebSocket(wsUrl);
    // 连接成功后发ping
    ws.onopen = () => {
      wsConnected.value = true;
      heartbeatInterval = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) ws.send("ping");
      }, 20000);
    };

    ws.onmessage = (event) => {
      if (event.data === 'pong') return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'TEXT' || msg.type === 'IMAGE') {
          messages.value.push({
            id: msg.id,
            senderId: msg.senderId,
            senderName: msg.senderName,
            content: msg.content,
            createdAt: msg.createdAt || new Date().toISOString(),
            type: msg.type
          });
        }
      } catch (e) {}
    };

    ws.onclose = (ev) => {
      wsConnected.value = false;
      if(heartbeatInterval) clearInterval(heartbeatInterval);
      if (currentRoom.value?.id === roomId) {
        const delay = Math.min(1000 * (2 ** reconnectAttempts), 5000);
        console.log(`Room 连接断开，${delay}ms 后尝试重连...`);
        reconnectTimer = setTimeout(() => {
          reconnectAttempts++;
          connectWs(roomId);
        }, delay);
      }
    };
  };

  //2:关闭消息长链接
  const closeRoomWS = () => {
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      ws.onclose = null;
      ws.close();
      ws = null;
    }
  };

  // 发送消息
  const sendMessage = (content: string, type: 'TEXT' | 'IMAGE' = 'TEXT') => {
    // 如果 ws 为 null 但有当前房间,尝试重新连接
    if (!ws && currentRoom.value?.id) {
      connectWs(currentRoom.value.id);
      // 等待连接建立后再发送(可选:添加重试逻辑)
      const checkAndSend = () => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ content, type }));
        } else if (ws?.readyState === WebSocket.CONNECTING) {
          setTimeout(checkAndSend, 100); // 100ms 后重试
        } else {
          console.error('[sendMessage] WS 连接失败2222');
        }
      };
      setTimeout(checkAndSend, 100);
      return;
    }
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ content, type }));
    } else {
      console.warn('[sendMessage] WS 未就绪,状态:', ws?.readyState);
    }
  };


  /**
   * ===============================
   * ************广播消息************
   * ===============================
   */
  let inboxWs : WebSocket | null = null
  let inboxTimer : any = null;
  let inboxReconnectAttempts : number = 0;
  let inboxReconnectTimer : any = null;
  // 1：广播信息 长链接
  const connectInboxWS = () => {
    closeInboxWS()
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = process.env.NODE_ENV === 'development' ? 'localhost:5173' : location.host;
    const wsUrl = `${protocol}//${host}/ws/inbox?token=${token.value}`;
    inboxWs = new WebSocket(wsUrl);
    inboxWs.onopen = () => {
      inboxReconnectAttempts = 0;
      inboxTimer = setInterval(() => {
        if (inboxWs?.readyState === WebSocket.OPEN) {
          inboxWs.send("ping");
        }
      }, 20000);
    };

    inboxWs.onclose = () => {
      if (inboxTimer) {
        clearInterval(inboxTimer);
      }
      // 如果还在登录状态尝试重新连接
      if (token.value) {
        const delay = Math.min(1000 * (2 ** inboxReconnectAttempts), 5000);
        console.log(`Inbox 断开，${delay}ms 后尝试重连...`);
        inboxReconnectTimer = setTimeout(() => {
          inboxReconnectAttempts++; connectInboxWS();
        }, delay);
      }
    };
    inboxWs.onerror = (e) => console.error("Inbox Error", e);
    inboxWs.onmessage = async (event) => {
      if (event.data === 'pong') return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'NOTIFICATION') {
          // const wasHidden = unhideRoom(msg.roomId);
          const room = roomList.value.find(r => r.id === msg.roomId);
          if (room) {
            room.lastMessage = {
              sender: msg.senderName,
              content: msg.content,
              time: msg.createdAt || new Date().toISOString(),
              type: msg.contentType
            }
            const otherRooms = roomList.value.filter(r => r.id !== msg.roomId);
            roomList.value = [room, ...otherRooms];
            if (currentRoom.value?.id !== msg.roomId) {
              room.unreadCount = (room.unreadCount || 0) + 1;
            }
          } else {
             await fetchRooms();
          }
        }
      } catch(e) { console.error("Inbox Msg Error", e); }
    };
  };

  // 2：关闭广播长链接
  const closeInboxWS = () => {
    if (inboxTimer) {
      clearInterval(inboxTimer);
      inboxTimer = null;
    }
    if (inboxReconnectTimer) {
      clearTimeout(inboxReconnectTimer);
      inboxReconnectTimer = null;
    }
    if (inboxWs) {
      inboxWs.onclose = null;
      inboxWs.close();
      inboxWs = null;
    }
  };


  if (currentRoom.value?.id && !wsConnected.value) {
    console.log('[HMR] 检测到房间状态保留，正在恢复 WS 连接...');
    connectWs(currentRoom.value.id);
  }

  // 同理恢复 Inbox 连接（只要有 Token 就应该连着）
  if (token.value && !inboxWs) {
    console.log('[HMR] 正在恢复 Inbox 连接...');
    connectInboxWS();
  }

  // ✅ 必须处理 Vite 的 HMR 销毁逻辑，否则旧连接会在后台堆积
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      closeRoomWS()
      closeInboxWS()
    });
  }

  return {
    roomList, contacts, currentRoom, messages, wsConnected, hasMore, isLoadingHistory,
    fetchRooms, fetchContacts, addContact, createDirectChat, enterRoom, loadMore, sendMessage ,closeInboxWS ,connectInboxWS,closeRoomWS,leaveRoom
  };
});

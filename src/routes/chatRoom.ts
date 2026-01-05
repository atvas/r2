import {Hono} from "hono";
import {drizzle} from "drizzle-orm/d1";
import {messages} from "../db/schema";
import {desc, eq} from "drizzle-orm";
import {Bindings} from "../types";
const chatRoomRoute = new Hono<{ Bindings: Bindings }>()

/**
 * 获取聊天记录
 */
chatRoomRoute.get('/rooms/:roomId/messages', async (c) => {
    const roomId = c.req.param('roomId');

    // 获取分页参数，默认为 0，每页 30 条
    const offset = parseInt(c.req.query('offset') || '0');
    const limit = 30;

    const db = drizzle(c.env.D1Databases);

    const history = await db.select()
        .from(messages)
        .where(eq(messages.roomId, roomId))
        .orderBy(desc(messages.createdAt)) // 按时间倒序查（最新的在前面）
        .limit(limit)
        .offset(offset);

    // 返回给前端时依然需要翻转，因为 UI 是从上往下按时间正序排列的
    return c.json(history.reverse());
});

/**
 * ws
 */
chatRoomRoute.get('/ws/:roomId', async (c) => {
    const roomId = c.req.param('roomId');
    const upgradeHeader = c.req.header('Upgrade');

    if (upgradeHeader !== 'websocket') {
        return c.text('Expected Upgrade: websocket', 426);
    }

    // 根据 roomId 获取唯一的 DO 实例 ID
    const id = c.env.CHAT_ROOM.idFromName(roomId);
    const stub = c.env.CHAT_ROOM.get(id);

    // 【关键步骤】构造新请求，显式注入 RoomID
    const url = new URL(c.req.url);
    const newRequest = new Request(url,c.req.raw)
    newRequest.headers.set("X-Room-ID", roomId);

    // 转发请求给 DO 处理
    return stub.fetch(newRequest);
});


chatRoomRoute.get('/ui/:roomId', (c) => {
    const roomId = c.req.param('roomId');

    return c.html(`
  <!DOCTYPE html>
  <html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${roomId}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
    <style>
      :root {
        --primary: #3b82f6;
        --primary-hover: #2563eb;
        --bg-body: #f3f4f6;
        --bg-white: #ffffff;
        --text-main: #1f2937;
        --text-secondary: #6b7280;
        --border-color: #e5e7eb;
        --bubble-me: #3b82f6;
        --bubble-other: #f9fafb;
        --bubble-other-border: #e5e7eb;
      }

      body {
        margin: 0;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        background-color: var(--bg-body);
        color: var(--text-main);
        height: 100vh;
        display: flex;
        overflow: hidden;
      }

      .app-layout {
        display: flex;
        width: 100%;
        max-width: 1400px;
        margin: 0 auto;
        background: var(--bg-white);
        box-shadow: 0 0 40px rgba(0,0,0,0.05);
      }
      
      @media (min-width: 1024px) {
        .app-layout {
          margin: 20px auto;
          border-radius: 16px;
          height: calc(100vh - 40px);
          overflow: hidden;
        }
      }

      .main-chat {
        flex: 1;
        display: flex;
        flex-direction: column;
        background: var(--bg-white);
        position: relative;
      }

      .chat-header {
        height: 64px;
        border-bottom: 1px solid var(--border-color);
        display: flex;
        align-items: center;
        padding: 0 24px;
        justify-content: space-between;
        background: rgba(255,255,255,0.9);
        backdrop-filter: blur(5px);
        z-index: 10;
      }
      
      .room-info {
        width: 100%;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      
      .room-info h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        text-transform: capitalize;
      }
      
      .status-box {
        font-size: 12px;
        color: var(--text-secondary);
        display: flex;
        align-items: center;
        gap: 6px;
      }
      
      .status-indicator {
        width: 8px;
        height: 8px;
        background: #e5e7eb;
        border-radius: 50%;
        transition: background 0.3s;
      }
      .status-indicator.connected { background: #10b981; }

      #messages {
        flex: 1;
        overflow-y: auto;
        padding: 24px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        scroll-behavior: auto; 
      }

      .message-group {
        display: flex;
        gap: 12px;
        max-width: 75%;
      }
      
      .message-group.other { align-self: flex-start; }
      .message-group.me { 
        align-self: flex-end; 
        flex-direction: row-reverse; 
      }

      .avatar {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: #e0e7ff;
        color: var(--primary);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 600;
        font-size: 14px;
        flex-shrink: 0;
      }
      
      .content-col {
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-width: 100%;
      }

      .sender-name {
        font-size: 12px;
        color: var(--text-secondary);
        margin-left: 2px;
      }
      .message-group.me .sender-name { display: none; }

      .bubble {
        padding: 10px 16px;
        font-size: 14px;
        line-height: 1.5;
        position: relative;
        word-wrap: break-word;
        box-shadow: 0 1px 2px rgba(0,0,0,0.05);
      }
      
      .message-group.other .bubble {
        background: var(--bubble-other);
        border: 1px solid var(--bubble-other-border);
        color: var(--text-main);
        border-radius: 0 12px 12px 12px;
      }
      
      .message-group.me .bubble {
        background: var(--bubble-me);
        color: white;
        border-radius: 12px 0 12px 12px;
      }

      .time {
        font-size: 10px;
        opacity: 0.7;
        margin-top: 4px;
        text-align: right;
        display: block;
      }

      .system-msg {
        align-self: center;
        font-size: 12px;
        color: #9ca3af;
        background: #f3f4f6;
        padding: 4px 12px;
        border-radius: 12px;
        margin: 10px 0;
      }
      
      .loading-tip {
        text-align: center;
        font-size: 12px;
        color: #9ca3af;
        display: none;
        width: 100%;
      }
      .loading-tip.show { 
      display: block; 
       width: 100%;
      }

      .input-area {
        padding: 20px 24px;
        background: var(--bg-white);
        border-top: 1px solid var(--border-color);
      }
      
      .input-wrapper {
        display: flex;
        align-items: center;
        gap: 10px;
        background: #f9fafb;
        border: 1px solid var(--border-color);
        border-radius: 12px;
        padding: 8px 8px 8px 16px;
        transition: all 0.2s;
      }
      .input-wrapper:focus-within {
        border-color: var(--primary);
        background: #fff;
        box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1);
      }
      
      input {
        flex: 1;
        border: none;
        background: transparent;
        outline: none;
        font-size: 14px;
        color: var(--text-main);
        font-family: inherit;
      }
      input::placeholder { color: #9ca3af; }

      button.send-btn {
        background: var(--primary);
        color: white;
        border: none;
        width: 36px;
        height: 36px;
        border-radius: 8px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.2s;
      }
      button.send-btn:hover { background: var(--primary-hover); }
      button.send-btn svg { width: 18px; height: 18px; fill: currentColor; }
      
      ::-webkit-scrollbar { width: 6px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 3px; }
    </style>
  </head>
  <body>
    <div class="app-layout">
      <div class="main-chat">
        <div class="chat-header">
          <div class="room-info">
            <h2># ${roomId}</h2>
            <div class="status-box" id="status-text">
              <div id="status-dot" class="status-indicator"></div>
              <span>离线</span>
            </div>
          </div>
        </div>

        <div id="messages">
          <div id="loading-tip" class="loading-tip">正在加载历史消息...</div>
          <!-- 消息插入区域 -->
        </div>

        <form id="chat-form" class="input-area">
          <div class="input-wrapper">
            <input type="text" id="msg-input" placeholder="输入消息发送..." autocomplete="off" />
            <button type="submit" class="send-btn">
              <svg viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"></path></svg>
            </button>
          </div>
        </form>
      </div>
    </div>

    <script>
      const roomId = "${roomId}";
      let username = localStorage.getItem('chat_username');
      if (!username) {
        username = prompt("👋 欢迎! 请输入你的名字:", "Guest" + Math.floor(Math.random() * 100));
        if(username) localStorage.setItem('chat_username', username);
      }

      const messagesDiv = document.getElementById('messages');
      const loadingTip = document.getElementById('loading-tip');
      const statusDot = document.getElementById('status-dot');
      const statusText = document.getElementById('status-text');
      const form = document.getElementById('chat-form');
      const input = document.getElementById('msg-input');
      
      // ==========================================
      // 状态管理
      // ==========================================
      let currentOffset = 0;
      const PAGE_SIZE = 30; 
      let isLoading = false;
      let hasMore = true;

      // ==========================================
      // 通知权限
      // ==========================================
      function requestNotificationPermission() {
        if (!("Notification" in window)) return;
        if (Notification.permission === "default") Notification.requestPermission();
      }
      document.addEventListener('click', () => {
        if (Notification.permission === "default") requestNotificationPermission();
      }, { once: true });

      function sendNotification(sender, content) {
        if (sender === username || document.visibilityState === 'visible') return;
        if (Notification.permission === "granted") {
          const n = new Notification(\`来自 \${sender} 的消息\`, { body: content, tag: roomId });
          n.onclick = () => { window.focus(); n.close(); };
        }
      }

      // ==========================================
      // 核心渲染逻辑 (注意 \\ 转义)
      // ==========================================
      function formatTime(isoString) {
        const date = isoString ? new Date(isoString) : new Date();
        return date.getHours().toString().padStart(2,'0') + ':' + date.getMinutes().toString().padStart(2,'0');
      }

      function createMessageDiv(msg) {
        const div = document.createElement('div');
        
        // 系统消息
        if (msg.sender === "System" || msg.type === "system") {
           div.className = 'system-msg';
           div.innerText = msg.content;
        } 
        // 用户消息
        else {
           const isMe = msg.senderName === username || msg.sender === username;
           const senderName = msg.senderName || msg.sender || 'Unknown';
           const initial = senderName.charAt(0).toUpperCase();
           const time = formatTime(msg.createdAt) || formatTime(msg.timestamp);
            
           div.className = 'message-group ' + (isMe ? 'me' : 'other');
           let html = '';
           
           // 下面的变量全部加了反斜杠 \\ 转义，确保是在前端 JS 执行替换
           if (!isMe) {
             html += \`<div class="avatar">\${initial}</div>\`;
           }
           html += \`
             <div class="content-col">
               \${!isMe ? \`<div class="sender-name">\${senderName}</div>\` : ''}
               <div class="bubble">
                 \${msg.content || ''}
                 <span class="time">\${time}</span>
               </div>
             </div>
           \`;
           div.innerHTML = html;
        }
        return div;
      }

      // 实时消息入口
      function addRealtimeMessage(msg) {
        const div = createMessageDiv(msg);
        messagesDiv.appendChild(div);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
      }

      // ==========================================
      // 历史记录加载
      // ==========================================
      async function loadHistory(isInitial = false) {
        if (isLoading || !hasMore) return;
        isLoading = true;
        
        if (!isInitial) loadingTip.classList.add('show');

        const oldScrollHeight = messagesDiv.scrollHeight;
        const oldScrollTop = messagesDiv.scrollTop;
        const anchor = loadingTip.nextSibling;

        try {
          // 注意 URL 参数也做了转义
          const res = await fetch(\`/chat/rooms/\${roomId}/messages?offset=\${currentOffset}\`);
          const history = await res.json();
          
          console.log(history)
          
          if (history.length < PAGE_SIZE) {
            console.log(isInitial)
            hasMore = false;
            if (!isInitial && (history.length === 0 || history.length < PAGE_SIZE)) {
               loadingTip.innerText = "没有更多历史消息了";
               // setTimeout(() => { 
               //   loadingTip.innerText = "正在加载历史消息..."; 
               //   loadingTip.classList.remove('show'); 
               // }, 2000);
            }
          }

          const fragment = document.createDocumentFragment();
          history.forEach(msg => {
             fragment.appendChild(createMessageDiv(msg));
          });

          if (isInitial) {
             messagesDiv.appendChild(fragment);
             messagesDiv.scrollTop = messagesDiv.scrollHeight;
          } else {
             messagesDiv.insertBefore(fragment, anchor);
             const newScrollHeight = messagesDiv.scrollHeight;
             messagesDiv.scrollTop = newScrollHeight - oldScrollHeight + oldScrollTop;
          }

          currentOffset += history.length;

        } catch (e) {
          console.error("History load failed", e);
        } finally {
          isLoading = false;
          if (!isInitial && hasMore) loadingTip.classList.remove('show');
          if (!hasMore && isInitial) loadingTip.style.display = 'none';
        }
      }

      messagesDiv.addEventListener('scroll', () => {
        if (messagesDiv.scrollTop < 50 && hasMore && !isLoading) {
          loadHistory(false);
        }
      });

      // ==========================================
      // WebSocket 连接
      // ==========================================
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = \`\${protocol}//\${window.location.host}/chat/ws/\${roomId}?user=\${encodeURIComponent(username)}\`;
      
      let ws;
      function connect() {
          ws = new WebSocket(wsUrl);
          ws.onopen = () => {
              statusDot.classList.add('connected');
              statusText.innerHTML = '<div id="status-dot" class="status-indicator connected"></div><span>在线</span>';
              
              currentOffset = 0;
              hasMore = true;
              isLoading = false;
              
              while (messagesDiv.lastChild && messagesDiv.lastChild !== loadingTip) {
                messagesDiv.removeChild(messagesDiv.lastChild);
              }
              
              loadHistory(true); 
          };
          ws.onmessage = (event) => {
              const data = JSON.parse(event.data);
              addRealtimeMessage(data);
              
              const sender = data.senderName || data.sender;
              sendNotification(sender, data.content);
          };
          ws.onclose = () => {
              statusDot.classList.remove('connected');
              statusText.innerHTML = '<div id="status-dot" class="status-indicator"></div><span>断开</span>';
              setTimeout(connect, 3000); 
          };
      }
      
      connect();

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const content = input.value.trim();
        if (!content) return;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(content);
          input.value = '';
        }
      });
    </script>
  </body>
  </html>
  `);

});

export default chatRoomRoute;
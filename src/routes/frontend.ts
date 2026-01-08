import { Hono } from 'hono';
const app = new Hono();

app.get('/', (c) => {
    return c.html(`
        <!DOCTYPE html>
        <html lang="zh-CN">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Cloudflare Chat</title>
            <script src="https://cdn.tailwindcss.com"></script>
            <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
            <script src="https://unpkg.com/vue@3/dist/vue.global.js"></script>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap');
                body { font-family: 'Inter', system-ui, sans-serif; }
                .scrollbar-hide::-webkit-scrollbar { display: none; }
                ::-webkit-scrollbar { width: 6px; height: 6px; }
                ::-webkit-scrollbar-track { background: transparent; }
                ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
                ::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
                [v-cloak] { display: none; }
                 .msg-container { overflow-anchor: none; }
                .animate-fade-in { animation: fadeIn 0.3s ease-out; }
                @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
                
                /* 图片样式 */
                .msg-image { max-width: 200px; max-height: 200px; border-radius: 8px; cursor: zoom-in; transition: transform 0.2s; object-fit: cover; }
                .msg-image:hover { transform: scale(1.02); }
                
                /* 预览弹窗过渡动画 */
                .preview-enter-active, .preview-leave-active { transition: opacity 0.3s ease; }
                .preview-enter-from, .preview-leave-to { opacity: 0; }
            </style>
        </head>
        <body class="bg-slate-50 h-screen overflow-hidden text-slate-800">
            <div id="app" v-cloak class="h-full flex flex-col">
                
                <!-- 图片预览模态框 (Lightbox) -->
                <transition name="preview">
                    <div v-if="previewImageUrl" class="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm" @click="closePreview">
                        <!-- 关闭按钮 -->
                        <button class="absolute top-4 right-4 text-white/70 hover:text-white text-3xl transition" @click.stop="closePreview">
                            <i class="fas fa-times"></i>
                        </button>
                        <!-- 图片容器 -->
                        <div class="relative max-w-full max-h-full" @click.stop>
                            <img :src="previewImageUrl" class="max-w-full max-h-[90vh] rounded-lg shadow-2xl object-contain animate-fade-in">
                            <!-- 下载/原图按钮 -->
                            <a :href="previewImageUrl" target="_blank" class="absolute bottom-4 right-4 bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-full text-xs backdrop-blur-md transition flex items-center gap-2" title="在新标签页打开">
                                <i class="fas fa-external-link-alt"></i> 原图
                            </a>
                        </div>
                    </div>
                </transition>
        
                <!-- 1. 登录/注册页 -->
                <div v-if="!token" class="flex-1 flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50">
                    <div class="bg-white/80 backdrop-blur-lg p-8 rounded-2xl shadow-xl w-96 border border-white/50">
                        <div class="text-center mb-8">
                            <div class="w-16 h-16 bg-blue-600 rounded-2xl mx-auto flex items-center justify-center text-white text-3xl shadow-lg shadow-blue-200 mb-4">
                                <i class="fas fa-comment-dots"></i>
                            </div>
                            <h1 class="text-2xl font-bold text-slate-800">Welcome Back</h1>
                            <p class="text-slate-400 text-sm mt-1">Cloudflare Edge Chat</p>
                        </div>
                        <div class="flex justify-center mb-6 bg-slate-100 p-1 rounded-lg">
                            <button @click="authMode='login'" :class="authMode=='login'?'bg-white text-blue-600 shadow-sm':'text-slate-500 hover:text-slate-700'" class="flex-1 py-2 rounded-md text-sm font-medium transition-all duration-200">登录</button>
                            <button @click="authMode='register'" :class="authMode=='register'?'bg-white text-blue-600 shadow-sm':'text-slate-500 hover:text-slate-700'" class="flex-1 py-2 rounded-md text-sm font-medium transition-all duration-200">注册</button>
                        </div>
                        <div class="space-y-4">
                            <div class="relative"><i class="fas fa-envelope absolute left-3 top-3 text-slate-400"></i><input v-model="authForm.email" type="email" placeholder="邮箱地址" class="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm"></div>
                            <div v-if="authMode=='register'" class="relative animate-fade-in"><i class="fas fa-user absolute left-3 top-3 text-slate-400"></i><input v-model="authForm.username" type="text" placeholder="用户名" class="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm"></div>
                            <div class="relative"><i class="fas fa-lock absolute left-3 top-3 text-slate-400"></i><input v-model="authForm.password" type="password" placeholder="密码" class="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm"></div>
                        </div>
                        <button @click="handleAuth" class="w-full mt-8 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-lg font-medium shadow-lg shadow-blue-200 transition-all duration-200 active:scale-[0.98]">{{ authMode=='login' ? '立即登录' : '创建账号' }}</button>
                    </div>
                </div>
        
                <!-- 2. 主界面 -->
                <div v-else class="flex-1 flex h-full bg-white">
                    <!-- 侧边栏 -->
                    <div class="w-72 bg-slate-50 border-r border-slate-200 flex flex-col">
                        <div class="p-4 border-b border-slate-200 flex justify-between items-center bg-white">
                            <div class="flex items-center gap-3">
                                <div class="relative"><div class="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-500 text-white flex items-center justify-center font-bold shadow-md">{{ currentUser.username[0].toUpperCase() }}</div><div class="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-white rounded-full"></div></div>
                                <div><div class="font-semibold text-slate-800 text-sm">{{ currentUser.username }}</div><div class="text-[10px] text-slate-400 font-mono bg-slate-100 px-1.5 py-0.5 rounded">#{{ currentUser.id }}</div></div>
                            </div>
                            <button @click="logout" class="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-red-500 transition flex items-center justify-center" title="退出"><i class="fas fa-power-off"></i></button>
                        </div>
                        <div class="flex p-2 gap-1 bg-slate-50">
                            <button @click="tab='rooms'" :class="tab=='rooms'?'bg-white text-blue-600 shadow-sm':'text-slate-500 hover:bg-slate-200/50'" class="flex-1 py-1.5 rounded-md text-xs font-medium transition-all flex items-center justify-center gap-2"><i class="fas fa-comments"></i> 会话</button>
                            <button @click="tab='contacts'" :class="tab=='contacts'?'bg-white text-blue-600 shadow-sm':'text-slate-500 hover:bg-slate-200/50'" class="flex-1 py-1.5 rounded-md text-xs font-medium transition-all flex items-center justify-center gap-2"><i class="fas fa-users"></i> 好友</button>
                        </div>
                        <div v-if="tab=='rooms'" class="flex-1 overflow-y-auto p-2 space-y-1">
                            <div v-if="roomList.length === 0" class="flex flex-col items-center justify-center h-40 text-slate-400"><i class="far fa-comment-alt text-2xl mb-2 opacity-50"></i><span class="text-xs">暂无会话</span></div>
                            <div v-for="room in roomList" :key="room.id" @click="enterRoom(room)" :class="currentRoom?.id===room.id ? 'bg-blue-50 border-blue-100' : 'bg-transparent border-transparent hover:bg-white hover:shadow-sm'" class="p-2.5 rounded-xl cursor-pointer flex items-center border transition-all duration-200 group relative pr-8">
                                <div class="relative shrink-0 mr-3 uppercase"><div class="w-11 h-11 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm transition-transform group-hover:scale-105" :class="room.type === 'DIRECT' ? 'bg-indigo-400' : 'bg-orange-400'">{{ room.name ? room.name[0] : "?" }}</div><div v-if="room.unreadCount" class="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] flex items-center justify-center rounded-full border-2 border-slate-50 px-1">{{ room.unreadCount }}</div></div>
                                <div class="flex-1 min-w-0"><div class="flex justify-between items-baseline mb-0.5"><div class="font-medium text-slate-700 truncate text-sm">{{ room.name || '未知会话' }}</div><div class="text-[10px] text-slate-400 shrink-0 ml-1">{{ room.lastMessage ? formatTime(room.lastMessage.time).split(' ')[1] : '' }}</div></div><div class="text-xs text-slate-500 truncate pr-2"><span v-if="room.lastMessage" :class="{'font-medium text-slate-600': room.unreadCount}">{{ isImage(room.lastMessage.content) ? '[图片]' : room.lastMessage.content }}</span><span v-else class="text-slate-400 italic">暂无消息...</span></div></div>
                                <button @click.stop="hideRoom(room.id)" class="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-slate-300 hover:bg-red-100 hover:text-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10"><i class="fas fa-times text-xs"></i></button>
                            </div>
                        </div>
                        <div v-if="tab=='contacts'" class="flex-1 overflow-y-auto flex flex-col p-2 space-y-2">
                           <div class="px-2 py-2 mb-2 bg-white rounded-lg border border-slate-200 shadow-sm flex gap-2"><input v-model="newFriendId" placeholder="输入 ID 添加好友" class="flex-1 min-w-0 bg-transparent text-xs outline-none text-slate-600 placeholder:text-slate-400"><button @click="addFriend" class="bg-blue-50 text-blue-600 hover:bg-blue-100 px-2 py-1 rounded text-xs font-medium transition"><i class="fas fa-plus"></i></button></div>
                           <div v-for="friend in friendList" :key="friend.id" @click="chatWithFriend(friend)" class="p-2.5 rounded-xl cursor-pointer hover:bg-white hover:shadow-sm border border-transparent hover:border-slate-100 flex items-center transition group"><div class="w-9 uppercase h-9 rounded-full bg-slate-200 text-slate-500 group-hover:bg-blue-100 group-hover:text-blue-600 flex items-center justify-center font-bold mr-3 text-xs transition-colors">{{ friend.username[0] }}</div><div class="flex-1"><div class="font-medium text-sm text-slate-700">{{ friend.username }}</div><div class="text-[10px] text-slate-400">#{{ friend.id }}</div></div><div class="w-6 h-6 rounded-full flex items-center justify-center text-slate-300 group-hover:text-blue-500"><i class="fas fa-comment-alt text-xs"></i></div></div>
                        </div>
                        <div class="p-3 border-t border-slate-200 bg-slate-50"><button @click="showCreateGroupModal=true" class="w-full bg-white border border-slate-200 text-slate-600 p-2.5 rounded-lg text-sm hover:bg-slate-50 hover:text-blue-600 hover:border-blue-200 transition shadow-sm font-medium flex items-center justify-center gap-2 group"><span class="w-5 h-5 rounded bg-slate-100 text-slate-400 group-hover:bg-blue-100 group-hover:text-blue-500 flex items-center justify-center text-xs"><i class="fas fa-hashtag"></i></span> 加入群聊 / 创建</button></div>
                    </div>
        
                    <!-- 聊天窗口 -->
                    <div class="flex-1 flex flex-col bg-slate-100 relative overflow-hidden">
                        <div v-if="!currentRoom" class="flex-1 flex flex-col items-center justify-center text-slate-300"><div class="w-24 h-24 bg-slate-200/50 rounded-full flex items-center justify-center mb-4 text-4xl text-slate-300 shadow-inner"><i class="fas fa-comments"></i></div><div class="font-medium">选择一个会话开始聊天</div></div>
                        <template v-else>
                            <div class="h-16 bg-white border-b border-slate-200 flex items-center px-6 justify-between shadow-sm z-20">
                                <div class="flex items-center gap-3">
                                    <div class="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm" :class="currentRoom.type === 'DIRECT' ? 'bg-indigo-400' : 'bg-orange-400'">{{ currentRoom.name ? currentRoom.name[0] : "#" }}</div>
                                    <div>
                                        <div class="font-bold text-slate-800 text-sm flex items-center gap-2">{{ currentRoom.name }}<span v-if="currentRoom.type === 'GROUP'" class="bg-orange-100 text-orange-600 text-[10px] px-1.5 py-0.5 rounded font-medium">GROUP</span></div>
                                        <div class="flex items-center gap-1.5 text-[10px]"><span class="w-1.5 h-1.5 rounded-full" :class="wsConnected ? 'bg-green-500 shadow-[0_0_5px_rgba(34,197,94,0.5)]' : 'bg-yellow-400 animate-pulse'"></span><span :class="wsConnected ? 'text-green-600' : 'text-slate-400'">{{ wsConnected ? '实时连接中' : '连接中...' }}</span></div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-4"><button v-if="currentRoom.type === 'GROUP'" @click="leaveRoom" class="w-8 h-8 rounded-full hover:bg-red-50 text-slate-400 hover:text-red-500 transition flex items-center justify-center" title="退出群组"><i class="fas fa-sign-out-alt"></i></button></div>
                            </div>
        
                            <div class="flex-1 overflow-y-auto p-6 space-y-6 msg-container" ref="msgContainer" @scroll="handleScroll">
                                <div v-if="hasMoreMsg" class="flex justify-center py-2"><button @click="loadHistory(currentRoom.id, true)" class="text-xs bg-slate-200/50 text-slate-500 px-3 py-1 rounded-full hover:bg-blue-100 hover:text-blue-600 transition"><i class="fas fa-history mr-1"></i> {{ isLoadingHistory ? '加载中...' : '加载更多历史消息' }}</button></div>
                                <div v-for="(msg, index) in messages" :key="msg.id" class="flex flex-col animate-fade-in w-full group" :class="msg.senderId === currentUser.id ? 'items-end' : 'items-start'">
                                    <div class="text-[10px] text-slate-400 mb-1 px-1 flex gap-2 items-center" :class="msg.senderId === currentUser.id ? 'flex-row-reverse' : 'flex-row'"><span class="font-medium text-slate-500">{{ msg.senderName }}</span></div>
                                    <div class="flex gap-2 max-w-[300px]" :class="msg.senderId === currentUser.id ? 'flex-row-reverse' : 'flex-row'">
                                        <div class="w-8 h-8 rounded-full shrink-0 text-center uppercase flex justify-center items-center" :class="msg.senderId === currentUser.id ? 'bg-blue-600 text-white' : ' bg-slate-300'">{{ msg.senderName[0] }}</div>
                                        <div class="relative max-w-[300px]">
                                            <div class="px-4 mt-1 py-2.5 rounded-2xl text-sm shadow-sm border w-fit break-words" :class="msg.senderId === currentUser.id ? 'bg-[#d4e5ff] text-black border-[#d4e5ff] rounded-tr-sm ml-auto' : 'bg-white text-slate-700 border-slate-100 rounded-tl-sm'">
                                                <!-- 图片渲染逻辑: 点击触发 openPreview -->
                                                <template v-if="isImage(msg.content)">
                                                    <img :src="msg.content" class="msg-image" alt="image" @click="openPreview(msg.content)" @load="scrollToBottomIfNew(index === messages.length-1)">
                                                </template>
                                                <template v-else>{{ msg.content }}</template>
                                            </div>
                                            <div class="text-[9px] mt-1 opacity-0 group-hover:opacity-100 transition-opacity absolute w-max bottom-0" :class="msg.senderId === currentUser.id ? 'right-full mr-2 text-slate-400' : 'left-full ml-2 text-slate-400'">{{ formatTime(msg.createdAt) }}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
        
                            <div class="p-4 bg-white border-t border-slate-200 shrink-0">
                                <form @submit.prevent="sendMessage" class="bg-slate-50 rounded-xl border border-slate-200 focus-within:border-blue-300 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all flex items-end p-2 gap-2 shadow-inner">
                                    <input type="file" ref="fileInput" accept="image/*" class="hidden" @change="handleFileUpload">
                                    <button type="button" @click="$refs.fileInput.click()" class="w-9 h-9 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-blue-50 transition flex items-center justify-center shrink-0" :disabled="isUploading">
                                        <i v-if="isUploading" class="fas fa-spinner fa-spin"></i><i v-else class="fas fa-image text-lg"></i>
                                    </button>
                                    
                                    <!-- [新增] 监听 paste 事件 -->
                                    <input v-model="inputMsg" 
                                           @paste="handlePaste"
                                           class="flex-1 bg-transparent border-none outline-none focus:ring-0 py-2.5 text-sm text-slate-700 placeholder:text-slate-400" 
                                           placeholder="输入消息 或 粘贴图片..."
                                           :disabled="!wsConnected">
                                           
                                    <button type="submit" :disabled="!inputMsg.trim() || !wsConnected" class="w-9 h-9 rounded-lg bg-blue-600 text-white shadow-md shadow-blue-200 hover:bg-blue-700 disabled:bg-slate-300 disabled:shadow-none disabled:cursor-not-allowed transition-all flex items-center justify-center shrink-0 transform active:scale-95"><i class="fas fa-paper-plane text-xs"></i></button>
                                </form>
                            </div>
                        </template>
                    </div>
                </div>
        
                <div v-if="showCreateGroupModal" class="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
                    <div class="bg-white rounded-2xl p-6 w-80 shadow-2xl scale-100 transition-transform">
                        <h3 class="text-lg font-bold text-slate-800 mb-1">加入群组</h3>
                        <p class="text-xs text-slate-400 mb-5">输入群组 ID 加入现有群聊</p>
                        <div class="space-y-4">
                            <input v-model="newGroupName" placeholder="输入群组 ID" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition text-sm">
                            <div class="flex justify-end gap-2 pt-2">
                                <button @click="showCreateGroupModal=false" class="px-4 py-2 text-slate-500 hover:bg-slate-50 rounded-lg text-sm font-medium transition">取消</button>
                                <button @click="handleCreateGroup" class="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium shadow-lg shadow-blue-200 hover:bg-blue-700 transition transform active:scale-95">确定</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        
            <script>
                const { createApp, ref, reactive, onMounted, nextTick, watch, onBeforeUnmount } = Vue;
        
                createApp({
                    setup() {
                        const API_BASE = window.location.origin;
                        const token = ref(localStorage.getItem('token') || '');
                        const currentUser = ref(JSON.parse(localStorage.getItem('user') || '{}'));
                        const authMode = ref('login');
                        const authForm = reactive({ email: '', username: '', password: '' });
                        const tab = ref('rooms');
                        const roomList = ref([]);
                        const friendList = ref([]); 
                        const currentRoom = ref(null);
                        const messages = ref([]);
                        const inputMsg = ref('');
                        const showCreateGroupModal = ref(false);
                        const newGroupName = ref('');
                        const newFriendId = ref('');
                        const isLoadingHistory = ref(false);
                        const msgContainer = ref(null);
                        const nextCursor = ref(null);
                        const hasMoreMsg = ref(false);
                        const fileInput = ref(null);
                        const isUploading = ref(false);
                        
                        // [新增] 预览图状态
                        const previewImageUrl = ref(null);
        
                        let ws = null;
                        let heartbeatTimer = null;
                        let reconnectTimer = null;
                        let reconnectAttempts = 0;
                        const wsConnected = ref(false);
                        let inboxWs = null;
                        let inboxTimer = null;
                        let inboxReconnectTimer = null;
                        let inboxReconnectAttempts = 0;
        
                        const fetchAPI = async (endpoint, options = {}) => {
                            const headers = { 'Content-Type': 'application/json' };
                            if (token.value) headers['Authorization'] = 'Bearer ' + token.value;
                            const res = await fetch(API_BASE + '/api' + endpoint, { ...options, headers: { ...headers, ...options.headers } });
                            const data = await res.json();
                            if (!res.ok) throw new Error(data.error || '请求失败');
                            return data;
                        };
        
                        const formatTime = (ts) => {
                            if (!ts) return '';
                            const d = new Date(ts);
                            const now = new Date();
                            if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                            return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        };
        
                        const isImage = (content) => {
                            if (!content) return false;
                            return content.match(/\\.(jpeg|jpg|gif|png|webp|bmp)$/i) != null || (content.startsWith('http') && content.includes('/images/'));
                        };
                        
                        const scrollToBottomIfNew = (isLatest) => { if (isLatest) scrollToBottom(); };
        
                        // [新增] 预览相关方法
                        const openPreview = (url) => { previewImageUrl.value = url; };
                        const closePreview = () => { previewImageUrl.value = null; };
        
                        // [修改] 通用上传方法，支持 File 对象
                        const uploadFile = async (file) => {
                            if (!file) return;
                            isUploading.value = true;
                            const formData = new FormData();
                            formData.append('file', file);
        
                            try {
                                const res = await fetch(API_BASE + '/files/upload', {
                                    method: 'POST',
                                    headers: { 'Authorization': 'Bearer 4d3xsY4dwHycOgcD90HsvussA7vxhaVU' },
                                    body: formData
                                });
                                const data = await res.json();
                                if (!res.ok) throw new Error(data.error || '上传失败');
        
                                if (data.data.url) {
                                    if (ws && ws.readyState === WebSocket.OPEN) {
                                        ws.send(JSON.stringify({ content: data.data.url }));
                                    }
                                } else {
                                    alert('上传成功但未返回链接');
                                }
                            } catch (e) {
                                console.error(e);
                                alert('上传失败: ' + e.message);
                            } finally {
                                isUploading.value = false;
                            }
                        };
        
                        // 文件选择器触发
                        const handleFileUpload = async (event) => {
                            const file = event.target.files[0];
                            if (file) {
                                await uploadFile(file);
                                event.target.value = ''; // 清空选择
                            }
                        };
        
                        // [新增] 粘贴事件处理
                        const handlePaste = async (event) => {
                            const items = (event.clipboardData || event.originalEvent.clipboardData).items;
                            for (let index in items) {
                                const item = items[index];
                                if (item.kind === 'file' && item.type.startsWith('image/')) {
                                    // 阻止默认粘贴（例如防止把图片二进制字符粘贴进输入框）
                                    event.preventDefault();
                                    const blob = item.getAsFile();
                                    // 上传这个图片
                                    await uploadFile(blob);
                                    return; // 只处理第一张图片
                                }
                            }
                            // 如果不是图片，不做处理，让它执行默认粘贴文本行为
                        };
        
                        const handleAuth = async () => {
                            try {
                                const endpoint = authMode.value === 'login' ? '/auth/login' : '/auth/register';
                                const data = await fetchAPI(endpoint, { method: 'POST', body: JSON.stringify(authForm) });
                                if (data.token) {
                                    token.value = data.token;
                                    currentUser.value = data.user;
                                    localStorage.setItem('token', token.value);
                                    localStorage.setItem('user', JSON.stringify(data.user));
                                    initData();
                                } else if (authMode.value === 'register') {
                                    alert('注册成功，请登录');
                                    authMode.value = 'login';
                                }
                            } catch (e) { alert(e.message); }
                        };
                        
                        const logout = () => {
                            token.value = '';
                            localStorage.removeItem('token');
                            localStorage.removeItem('lastRoomId');
                            closeRoomWS();
                            closeInboxWS();
                            roomList.value = [];
                            currentRoom.value = null;
                        };
                        
                        const closeInboxWS = () => {
                             if (inboxTimer) clearInterval(inboxTimer);
                             if (inboxReconnectTimer) clearTimeout(inboxReconnectTimer);
                             if (inboxWs) { inboxWs.onclose = null; inboxWs.onmessage = null; inboxWs.onerror = null; inboxWs.close(); inboxWs = null; }
                        };
        
                        const connectInboxWS = () => {
                            if (inboxTimer) clearInterval(inboxTimer);
                            if (inboxWs) { inboxWs.onclose = null; inboxWs.close(); inboxWs = null; }
                            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
                            const wsUrl = \`\${protocol}//\${window.location.host}/ws/inbox?token=\${token.value}\`;
                            inboxWs = new WebSocket(wsUrl);
                            inboxWs.onopen = () => {
                                 console.log("Inbox Connected");
                                 inboxReconnectAttempts = 0;
                                 inboxTimer = setInterval(() => { if (inboxWs && inboxWs.readyState === WebSocket.OPEN) { inboxWs.send("ping"); } }, 20000);
                            };
                            inboxWs.onclose = () => {
                                if (inboxTimer) clearInterval(inboxTimer);
                                if (token.value) {
                                    const delay = Math.min(1000 * (2 ** inboxReconnectAttempts), 5000);
                                    console.log(\`Inbox 断开，\${delay}ms 后尝试重连...\`);
                                    inboxReconnectTimer = setTimeout(() => { inboxReconnectAttempts++; connectInboxWS(); }, delay);
                                }
                            };
                            inboxWs.onerror = (e) => console.error("Inbox Error", e);
                            inboxWs.onmessage = (event) => {
                                if (event.data === 'pong') return;
                                try {
                                    const msg = JSON.parse(event.data);
                                    if (msg.type === 'NOTIFICATION') { 
                                        const wasHidden = unhideRoom(msg.roomId);
                                        const room = roomList.value.find(r => r.id === msg.roomId);
                                        if (room) {
                                            room.lastMessage = { content: msg.content, time: msg.createdAt || new Date().toISOString() };
                                            const otherRooms = roomList.value.filter(r => r.id !== msg.roomId);
                                            roomList.value = [room, ...otherRooms];
                                            if (currentRoom.value?.id !== msg.roomId) { room.unreadCount = (room.unreadCount || 0) + 1; }
                                        } else { fetchRooms(); }
                                    }
                                } catch(e) { console.error("Inbox Msg Error", e); }
                            };
                        };
                        
                        const initData = async () => { await fetchRooms(); fetchFriends(); connectInboxWS(); const lastId = localStorage.getItem('lastRoomId'); if (lastId) { const target = roomList.value.find(r => r.id === lastId); if (target) { enterRoom(target); } } };
                        watch(tab, (newTab) => { if (newTab === 'rooms') fetchRooms(); else if (newTab === 'contacts') fetchFriends(); });
        
                        const fetchFriends = async () => { if (!token.value) return; try { const data = await fetchAPI('/friends/list'); friendList.value = data.data || []; } catch (e) { console.error(e); } };
                        const addFriend = async () => { if (!newFriendId.value) return; try { await fetchAPI('/friends/add', { method: 'POST', body: JSON.stringify({ friendId: newFriendId.value }) }); alert('添加成功'); newFriendId.value = ''; fetchFriends(); } catch (e) { alert(e.message); } };
                        const fetchRooms = async () => { if (!token.value) return; try { const data = await fetchAPI('/rooms/list'); let list = Array.isArray(data) ? data : (data.data || []); const hiddenRooms = JSON.parse(localStorage.getItem('hiddenRooms') || '[]'); if (hiddenRooms.length > 0) { list = list.filter(r => !hiddenRooms.includes(r.id)); } roomList.value = list; } catch (e) { console.error(e); } };
                        const handleCreateGroup = async () => { if (!newGroupName.value) return; try { await fetchAPI(\`/rooms/$\{newGroupName.value}/join\`, { method: 'POST' }); alert('加入成功'); showCreateGroupModal.value = false; newGroupName.value = ''; fetchRooms(); } catch (e) { alert(e.message); } };
                        const hideRoom = (roomId) => { roomList.value = roomList.value.filter(r => r.id !== roomId); if (currentRoom.value?.id === roomId) { currentRoom.value = null; messages.value = []; closeRoomWS(); } const hiddenRooms = JSON.parse(localStorage.getItem('hiddenRooms') || '[]'); if (!hiddenRooms.includes(roomId)) { hiddenRooms.push(roomId); localStorage.setItem('hiddenRooms', JSON.stringify(hiddenRooms)); } };
                        const unhideRoom = (roomId) => { let hiddenRooms = JSON.parse(localStorage.getItem('hiddenRooms') || '[]'); if (hiddenRooms.includes(roomId)) { hiddenRooms = hiddenRooms.filter(id => id !== roomId); localStorage.setItem('hiddenRooms', JSON.stringify(hiddenRooms)); return true; } return false; };
        
                        const chatWithFriend = async (friend) => { try { const res = await fetchAPI('/rooms/create', { method: 'POST', body: JSON.stringify({ type: "DIRECT", memberIds: [friend.id] }) }); const roomData = res.data || res; if (!roomData || !roomData.id) throw new Error("创建会话失败"); unhideRoom(roomData.id); const targetRoom = { id: roomData.id, name: friend.username, type: 'DIRECT', lastMessage: null, unreadCount: 0, avatar: null }; const exists = roomList.value.find(r => r.id === targetRoom.id); if (!exists) { roomList.value = [targetRoom, ...roomList.value]; } tab.value = 'rooms'; await nextTick(); enterRoom(exists || targetRoom); fetchRooms(); } catch (e) { alert(e.message); } };
                        const leaveRoom = async () => { if (!confirm('确定要退出群组吗？')) return; try { await fetchAPI(\`/rooms/\${currentRoom.value.id}/leave\`, { method: 'POST' }); currentRoom.value = null; closeRoomWS(); fetchRooms(); } catch (e) { alert(e.message); } };
        
                        const enterRoom = async (room) => { if (currentRoom.value?.id === room.id) return; closeRoomWS(); currentRoom.value = room; localStorage.setItem('lastRoomId', room.id); room.unreadCount = 0; messages.value = []; nextCursor.value = null; hasMoreMsg.value = false; await loadHistory(room.id); scrollToBottom(); connectWS(room.id); };
                        const loadHistory = async (roomId, isMore = false) => { if (isLoadingHistory.value) return; isLoadingHistory.value = true; let previousScrollHeight = 0; if (isMore && msgContainer.value) { previousScrollHeight = msgContainer.value.scrollHeight; } try { let endpoint = \`/rooms/\${roomId}/messages?limit=20\`; if (isMore && nextCursor.value) endpoint += \`&cursor=\${nextCursor.value}\`; const json = await fetchAPI(endpoint); const list = json.data.list || []; if (isMore) { messages.value = [...list, ...messages.value]; await nextTick(); if (msgContainer.value) { msgContainer.value.scrollTop = msgContainer.value.scrollHeight - previousScrollHeight; } } else { messages.value = list; await nextTick(); scrollToBottom(); } nextCursor.value = json.pagination?.nextCursor || json.data.pagination?.nextCursor; hasMoreMsg.value = json.pagination?.hasMore || json.data.pagination?.hasMore; } catch (e) { console.error("加载历史失败", e); } finally { isLoadingHistory.value = false; } };
                        
                        const closeRoomWS = () => { if (ws) { ws.onclose = null; ws.onmessage = null; ws.onerror = null; ws.onopen = null; ws.close(); ws = null; } if (heartbeatTimer) clearInterval(heartbeatTimer); if (reconnectTimer) clearTimeout(reconnectTimer); wsConnected.value = false; };
                        const connectWS = (roomId) => { closeRoomWS(); const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'; const wsUrl = \`\${protocol}//\${window.location.host}/ws/room?roomId=\${roomId}&token=\${token.value}\`; ws = new WebSocket(wsUrl); ws.onopen = () => { wsConnected.value = true; reconnectAttempts = 0; heartbeatTimer = setInterval(() => { if (ws && ws.readyState === WebSocket.OPEN) { ws.send("ping"); } }, 20000); }; ws.onclose = () => { 
                        wsConnected.value = false; 
                        if (heartbeatTimer) clearInterval(heartbeatTimer); 
                        if (currentRoom.value?.id === roomId) { const delay = Math.min(1000 * (2 ** reconnectAttempts), 5000); console.log(\`Room 连接断开，\${delay}ms 后尝试重连...\`); reconnectTimer = setTimeout(() => { reconnectAttempts++; connectWS(roomId); }, delay); } }; ws.onerror = (e) => console.error("WS Error", e); ws.onmessage = (event) => { if (event.data === 'pong') return; try { const msg = JSON.parse(event.data); if (msg.type === 'MSG') { if (currentRoom.value?.id !== roomId) return; messages.value.push({ id: msg.id, senderId: msg.senderId, senderName: msg.senderName, content: msg.content, createdAt: msg.createdAt || new Date().toISOString() }); scrollToBottom(); const r = roomList.value.find(r => r.id === roomId); if (r) { r.lastMessage = { content: msg.content, time: msg.createdAt }; } } } catch(e) {} }; };
        
                        const sendMessage = () => { if (!inputMsg.value.trim() || !ws || ws.readyState !== WebSocket.OPEN) return; const payload = { content: inputMsg.value }; ws.send(JSON.stringify(payload)); inputMsg.value = ''; };
                        const scrollToBottom = () => { nextTick(() => { if (msgContainer.value) msgContainer.value.scrollTop = msgContainer.value.scrollHeight; }); };
                        const handleScroll = (e) => { if (e.target.scrollTop === 0 && hasMoreMsg.value) loadHistory(currentRoom.value.id, true); }
        
                        onMounted(() => { if (token.value) initData(); });
                        onBeforeUnmount(() => { closeRoomWS(); closeInboxWS(); });
        
                        return {
                            token, currentUser, authMode, authForm, handleAuth, logout,
                            tab, roomList, friendList, currentRoom, enterRoom,
                            messages, inputMsg, sendMessage, wsConnected,
                            msgContainer, hasMoreMsg, nextCursor, isLoadingHistory, loadHistory, handleScroll,
                            formatTime, newFriendId, addFriend,
                            showCreateGroupModal, newGroupName, handleCreateGroup,
                            chatWithFriend, leaveRoom, hideRoom,
                            fileInput, isUploading, handleFileUpload, isImage, scrollToBottomIfNew,
                            // [新增] 暴露预览状态和方法
                            previewImageUrl, openPreview, closePreview, handlePaste
                        };
                    }
                }).mount('#app');
            </script>
        </body>
        </html>

    `);
});

export default app;

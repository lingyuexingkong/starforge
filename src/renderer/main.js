let currentConfig = null;
let chatHistory = []; 
let currentAvatarId = 1; 
let currentRound = 0;

// 历史分身快照存储
let avatarHistory = [
  { id: 1, title: 'A1 — 初始分身', rounds: 0, messages: [] }
];

document.addEventListener('DOMContentLoaded', async () => {
  const input = document.getElementById('userInput');
  const sendBtn = document.getElementById('sendBtn');
  const switchBtn = document.getElementById('switchAvatarBtn');
  const chatMessages = document.getElementById('chatMessages');
  
  const settingsModal = document.getElementById('settingsModal');
  const handoffModal = document.getElementById('handoffModal');
  const handoffStep1 = document.getElementById('handoffStep1');
  const handoffStep2 = document.getElementById('handoffStep2');
  
  // 更新初始欢迎语
  chatMessages.innerHTML = '<div class="message system"><div class="msg-content">你正在与分身 A1 对话。</div></div>';

  currentConfig = await window.starforgeAPI.getConfig();
  if (!currentConfig) settingsModal.style.display = 'flex';

  // --- 设置交互 ---
  document.getElementById('openSettingsBtn').addEventListener('click', () => {
    if (currentConfig) {
      document.getElementById('apiUrl').value = currentConfig.apiUrl || '';
      document.getElementById('apiKey').value = currentConfig.apiKey || '';
      document.getElementById('modelName').value = currentConfig.modelName || '';
    }
    settingsModal.style.display = 'flex';
  });

  document.getElementById('closeConfigBtn').addEventListener('click', () => settingsModal.style.display = 'none');

  document.getElementById('saveConfigBtn').addEventListener('click', async () => {
    currentConfig = {
      apiUrl: document.getElementById('apiUrl').value.trim(),
      apiKey: document.getElementById('apiKey').value.trim(),
      modelName: document.getElementById('modelName').value.trim()
    };
    await window.starforgeAPI.saveConfig(currentConfig);
    settingsModal.style.display = 'none';
    appendMessage('system', 'API 配置已更新');
  });

  // --- 发送消息交互 ---
  sendBtn.addEventListener('click', async () => {
    const text = input.value.trim();
    if (!text || !currentConfig) return;

    appendMessage('user', text);
    input.value = '';
    chatHistory.push({ role: 'user', content: text });
    
    // 更新当前分身的记录
    const currentData = avatarHistory.find(a => a.id === currentAvatarId);
    currentData.messages.push({ role: 'user', content: text });
    currentRound++;
    updateAvatarMeta();

    const loadingDiv = appendMessage('assistant', '思考中...');
    sendBtn.disabled = true;

    const response = await window.starforgeAPI.sendRequest({
      apiUrl: currentConfig.apiUrl,
      apiKey: currentConfig.apiKey,
      modelName: currentConfig.modelName,
      messages: chatHistory
    });

    loadingDiv.remove();
    sendBtn.disabled = false;

    if (response.success) {
      appendMessage('assistant', response.content);
      chatHistory.push({ role: 'assistant', content: response.content });
      currentData.messages.push({ role: 'assistant', content: response.content });
    } else {
      appendMessage('system', `请求失败: ${response.error}`);
      chatHistory.pop();
      currentRound--;
      updateAvatarMeta();
    }
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendBtn.click(); }
  });

  // --- 左侧分身列表点击（查看历史 或 切回当前） ---
  document.getElementById('avatarList').addEventListener('click', (e) => {
    const item = e.target.closest('.avatar-item');
    if (!item) return;
    
    const avatarId = parseInt(item.getAttribute('data-id'));
    
    // 切换高亮
    document.querySelectorAll('.avatar-item').forEach(el => el.classList.remove('active'));
    item.classList.add('active');

    // 渲染对应的对话
    const historyData = avatarHistory.find(a => a.id === avatarId);
    if (historyData) {
      chatMessages.innerHTML = '';
      if (avatarId !== currentAvatarId) {
         appendMessage('system', `正在查看冻结分身 A${avatarId} 的历史记录（只读模式）`);
      } else {
         appendMessage('system', `你正在与分身 A${avatarId} 对话。`);
      }
      historyData.messages.forEach(msg => {
          if(msg.role !== 'system') appendMessage(msg.role, msg.content);
      });
    }

    // 【关键修复】根据点开的身份，切换输入框和按钮状态
    if (avatarId === currentAvatarId) {
      // 点回当前分身，恢复可输入状态
      input.disabled = false;
      input.placeholder = '输入消息...';
      sendBtn.disabled = false;
      switchBtn.disabled = false;
      
      // 恢复底层的 chatHistory（以防万一）
      chatHistory = avatarHistory.find(a => a.id === currentAvatarId).messages.slice();
    } else {
      // 查看历史分身，进入只读状态
      input.disabled = true;
      input.placeholder = '冻结的分身无法继续对话，请点击上方分身列表切回当前对话';
      sendBtn.disabled = true;
      switchBtn.disabled = true; // 历史模式下不能换分身
    }
  });

  // --- 换分身核心交互 ---
  switchBtn.addEventListener('click', () => {
    if (chatHistory.length < 2) {
      alert('对话太少，至少聊几轮再换分身吧~');
      return;
    }
    handoffStep1.style.display = 'block';
    handoffStep2.style.display = 'none';
    handoffModal.style.display = 'flex';
  });

  document.getElementById('cancelHandoffBtn').addEventListener('click', () => handoffModal.style.display = 'none');
  document.getElementById('backHandoffBtn').addEventListener('click', () => {
    handoffStep1.style.display = 'block';
    handoffStep2.style.display = 'none';
  });

  document.getElementById('generateHandoffBtn').addEventListener('click', async () => {
    const focus = document.getElementById('focusInput').value.trim();
    const btn = document.getElementById('generateHandoffBtn');
    btn.textContent = 'AI 提炼中...';
    btn.disabled = true;

    const prompt = `以下是用户与AI的对话历史。${focus ? `用户表示接下来关注的要点是：${focus}。` : '请全量交接。'}
请阅读以上全部对话，生成一份交接清单。清单应包含：
1. 用户的核心需求和背景
2. 当前进展
3. 关键代码或数据
4. 未解决的问题
5. 重要约束条件
删除闲聊。交接清单应该简洁清晰。不要编造。`;

    const msgs = [...chatHistory, { role: 'user', content: prompt }];

    const res = await window.starforgeAPI.sendRequest({
      apiUrl: currentConfig.apiUrl,
      apiKey: currentConfig.apiKey,
      modelName: currentConfig.modelName,
      messages: msgs
    });

    btn.textContent = '生成交接清单';
    btn.disabled = false;

    if (res.success) {
      document.getElementById('handoffText').value = res.content;
      handoffStep1.style.display = 'none';
      handoffStep2.style.display = 'block';
    } else {
      alert('生成失败: ' + res.error);
    }
  });

  document.getElementById('confirmHandoffBtn').addEventListener('click', () => {
    const handoffContent = document.getElementById('handoffText').value.trim();
    handoffModal.style.display = 'none';
    document.getElementById('focusInput').value = '';

    // 1. 更新旧分身状态数据
    const oldData = avatarHistory.find(a => a.id === currentAvatarId);
    oldData.rounds = currentRound;
    
    // 2. 更新旧分身 UI
    const oldAvatar = document.querySelector(`.avatar-item[data-id="${oldData.id}"]`);
    if (oldAvatar) {
      oldAvatar.classList.remove('active');
      oldAvatar.querySelector('.avatar-meta').textContent = `${currentRound} 轮 · 冻结`;
      oldAvatar.removeAttribute('id'); // 去掉 currentAvatar 标记
    }

    // 3. 创建新分身
    currentAvatarId++;
    currentRound = 0;
    
    avatarHistory.push({
      id: currentAvatarId, title: `A${currentAvatarId} — 接替分身`, rounds: 0, messages: []
    });

    const newAvatarHtml = `
      <div class="avatar-item active" id="currentAvatar" data-id="${currentAvatarId}">
        <div class="avatar-title">A${currentAvatarId} — 接替分身</div>
        <div class="avatar-meta">0 轮 · 当前</div>
      </div>
    `;
    document.getElementById('avatarList').insertAdjacentHTML('afterbegin', newAvatarHtml);

    // 4. 清空对话区，恢复输入
    chatMessages.innerHTML = '';
    input.disabled = false;
    input.placeholder = '输入消息...';
    sendBtn.disabled = false;
    switchBtn.disabled = false;

    // 5. 重置纯净的 ChatHistory
    chatHistory = [
      { role: 'system', content: `你是分身 A${currentAvatarId}。你刚从前任分身手里接过了工作。以下是前任留给你的交接清单：\n\n${handoffContent}\n\n请基于此交接清单，继续与用户对话。` }
    ];

    // 把系统提示也存进历史记录里
    avatarHistory[avatarHistory.length - 1].messages.push({ role: 'system', content: `已接收交接清单。` });

    appendMessage('system', `A${currentAvatarId} 已接管。交接清单已载入底层。`);
    appendMessage('assistant', `你好，我是新接手的 A${currentAvatarId}。我已经读取了交接清单，完全了解目前的进度。请问接下来我们做什么？`);
  });

  function updateAvatarMeta() {
    const meta = document.querySelector('#currentAvatar .avatar-meta');
    if (meta) meta.textContent = `${currentRound} 轮 · 当前`;
  }

  function appendMessage(role, text) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${role}`;
    const contentDiv = document.createElement('div');
    contentDiv.className = 'msg-content';
    contentDiv.textContent = text;
    msgDiv.appendChild(contentDiv);
    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return msgDiv;
  }
});
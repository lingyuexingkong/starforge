let currentConfig = null;
let currentAvatarId = 1; 
let currentRound = 0;

// avatarHistory 是唯一的数据真相源
let avatarHistory = [
  { 
    id: 1, 
    title: 'A1 — 初始分身', 
    rounds: 0, 
    messages: [] 
  }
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

  // --- 窗口控制 ---
  document.getElementById('btn-min').addEventListener('click', () => window.starforgeAPI.windowControl.minimize());
  document.getElementById('btn-max').addEventListener('click', () => window.starforgeAPI.windowControl.maximize());
  document.getElementById('btn-close').addEventListener('click', () => window.starforgeAPI.windowControl.close());

  // --- 下拉菜单 ---
  const menuTrigger = document.querySelector('.menu-trigger');
  const dropdownMenu = document.getElementById('dropdownMenu');
  
  menuTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdownMenu.style.display = dropdownMenu.style.display === 'block' ? 'none' : 'block';
  });

  document.addEventListener('click', () => {
    dropdownMenu.style.display = 'none';
  });

  document.getElementById('menuSettings').addEventListener('click', () => {
    if (currentConfig) {
      document.getElementById('apiUrl').value = currentConfig.apiUrl || '';
      document.getElementById('apiKey').value = currentConfig.apiKey || '';
      document.getElementById('modelName').value = currentConfig.modelName || '';
    }
    settingsModal.style.display = 'flex';
  });

  document.getElementById('menuAbout').addEventListener('click', () => {
    alert('星拓分身 (StarForge) v0.1\n基于 Electron 构建的本地 AI 客户端。');
  });

  document.getElementById('menuQuit').addEventListener('click', () => {
    window.starforgeAPI.windowControl.close();
  });

  // --- 初始化 ---
  currentConfig = await window.starforgeAPI.getConfig();
  if (!currentConfig) settingsModal.style.display = 'flex';

  // 初始化 A1 系统提示
  avatarHistory[0].messages.push({ role: 'system', content: '你是分身 A1，请与用户开始对话。' });
  updateChatUI(currentAvatarId);

  // --- 设置保存 ---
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

  // --- 发送消息 ---
  sendBtn.addEventListener('click', async () => {
    const text = input.value.trim();
    if (!text || !currentConfig) {
      if (!currentConfig) alert("请通过左上角菜单设置 API Key");
      return;
    }

    const currentData = avatarHistory.find(a => a.id === currentAvatarId);
    
    // 1. 更新 UI 和 数据
    appendMessage('user', text);
    input.value = '';
    currentData.messages.push({ role: 'user', content: text });
    currentRound++;
    currentData.rounds = currentRound;
    updateAvatarMeta();

    // 2. 请求 API
    const loadingDiv = appendMessage('assistant', '思考中...');
    sendBtn.disabled = true;

    const response = await window.starforgeAPI.sendRequest({
      apiUrl: currentConfig.apiUrl,
      apiKey: currentConfig.apiKey,
      modelName: currentConfig.modelName,
      messages: currentData.messages // 直接传当前分身的历史
    });

    loadingDiv.remove();
    sendBtn.disabled = false;

    if (response.success) {
      appendMessage('assistant', response.content);
      currentData.messages.push({ role: 'assistant', content: response.content });
    } else {
      appendMessage('system', `请求失败: ${response.error}`);
      currentData.messages.pop(); // 回滚用户消息
      currentRound--;
      currentData.rounds = currentRound;
      updateAvatarMeta();
    }
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendBtn.click(); }
  });

  // --- 切换分身 ---
  document.getElementById('avatarList').addEventListener('click', (e) => {
    const item = e.target.closest('.avatar-item');
    if (!item) return;
    
    const avatarId = parseInt(item.getAttribute('data-id'));
    
    document.querySelectorAll('.avatar-item').forEach(el => el.classList.remove('active'));
    item.classList.add('active');

    updateChatUI(avatarId);

    if (avatarId === currentAvatarId) {
      input.disabled = false;
      input.placeholder = '输入消息...';
      sendBtn.disabled = false;
      switchBtn.disabled = false;
    } else {
      input.disabled = true;
      input.placeholder = '冻结的分身无法继续对话';
      sendBtn.disabled = true;
      switchBtn.disabled = true;
    }
  });

  // --- 换分身 (星拓) ---
  switchBtn.addEventListener('click', () => {
    if (avatarHistory.find(a => a.id === currentAvatarId).messages.length < 3) {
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

    const currentData = avatarHistory.find(a => a.id === currentAvatarId);
    const prompt = `以下是用户与AI的对话历史。${focus ? `用户表示接下来关注的要点是：${focus}。` : '请全量交接。'}
请阅读以上全部对话，生成一份交接清单。清单应包含：
1. 用户的核心需求和背景
2. 当前进展
3. 关键代码或数据
4. 未解决的问题
5. 重要约束条件
删除闲聊。交接清单应该简洁清晰。不要编造。`;

    const msgs = [...currentData.messages, { role: 'user', content: prompt }];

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

  // --- 确认交接 ---
  document.getElementById('confirmHandoffBtn').addEventListener('click', () => {
    const handoffContent = document.getElementById('handoffText').value.trim();
    handoffModal.style.display = 'none';
    document.getElementById('focusInput').value = '';

    // 1. 冻结旧分身
    const oldData = avatarHistory.find(a => a.id === currentAvatarId);
    const oldAvatarEl = document.querySelector(`.avatar-item[data-id="${oldData.id}"]`);
    if (oldAvatarEl) {
      oldAvatarEl.classList.remove('active');
      oldAvatarEl.querySelector('.avatar-meta').textContent = `${oldData.rounds} 轮 · 冻结`;
      oldAvatarEl.removeAttribute('id'); 
    }

    // 2. 创建新分身数据（包含完整的交接清单和打招呼消息）
    currentAvatarId++;
    currentRound = 0;
    
    const sysPrompt = `你是分身 A${currentAvatarId}。你刚从前任分身手里接过了工作。以下是前任留给你的交接清单：\n\n${handoffContent}\n\n请基于此交接清单，继续与用户对话。`;
    const greeting = `你好，我是新接手的 A${currentAvatarId}。我已经读取了交接清单，完全了解目前的进度。请问接下来我们做什么？`;

    const newAvatarData = {
      id: currentAvatarId, 
      title: `A${currentAvatarId} — 接替分身`, 
      rounds: 0, 
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'assistant', content: greeting }
      ]
    };
    avatarHistory.push(newAvatarData);

    // 3. 渲染新分身 UI
    const newAvatarHtml = `
      <div class="avatar-item active" id="currentAvatar" data-id="${currentAvatarId}">
        <div class="avatar-title">A${currentAvatarId} — 接替分身</div>
        <div class="avatar-meta">0 轮 · 当前</div>
      </div>
    `;
    document.getElementById('avatarList').insertAdjacentHTML('afterbegin', newAvatarHtml);

    // 4. 更新中栏 UI 和状态
    chatMessages.innerHTML = '';
    input.disabled = false;
    input.placeholder = '输入消息...';
    sendBtn.disabled = false;
    switchBtn.disabled = false;

    appendMessage('system', `A${currentAvatarId} 已接管。交接清单已载入底层。`);
    appendMessage('assistant', greeting);
  });

  // 辅助函数
  function updateChatUI(avatarId) {
    const historyData = avatarHistory.find(a => a.id === avatarId);
    if (!historyData) return;
    
    chatMessages.innerHTML = '';
    if (avatarId !== currentAvatarId) {
      appendMessage('system', `正在查看冻结分身 A${avatarId} 的历史记录（只读模式）`);
    } else {
      appendMessage('system', `你正在与分身 A${avatarId} 对话。`);
    }
    
    // 跳过第一条系统提示，渲染其余的消息
    historyData.messages.forEach((msg, index) => {
      if (msg.role !== 'system') {
        appendMessage(msg.role, msg.content);
      }
    });
  }

  function updateAvatarMeta() {
    const currentData = avatarHistory.find(a => a.id === currentAvatarId);
    if (currentData) {
      const meta = document.querySelector('#currentAvatar .avatar-meta');
      if (meta) meta.textContent = `${currentRound} 轮 · 当前`;
    }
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
(() => {
  const connectionDot = document.getElementById('connection-dot');
  const connectionLabel = document.getElementById('connection-label');
  const receiverLabel = document.getElementById('receiver-label');
  const receiverMark = document.querySelector('.receiver-mark');
  const triggerButton = document.getElementById('trigger-button');
  const stopButton = document.getElementById('stop-button');
  const feedback = document.getElementById('feedback');

  let socket;
  let reconnectTimer;
  let receiverCount = 0;
  let commandPending = false;
  let heartbeatTimer;
  let lastPongAt = 0;

  function render() {
    const connected = socket?.readyState === WebSocket.OPEN;
    connectionDot.className = `signal ${connected ? 'online' : 'offline'}`;
    connectionLabel.textContent = connected ? 'Conectado' : socket?.readyState === WebSocket.CONNECTING ? 'Conectando' : 'Reconectando';
    receiverLabel.textContent = receiverCount === 1
      ? '1 tela pronta'
      : receiverCount > 1 ? `${receiverCount} telas prontas` : 'Nenhuma tela conectada';
    receiverMark.classList.toggle('ready', receiverCount > 0);
    triggerButton.disabled = !connected || receiverCount === 0 || commandPending;
    stopButton.disabled = !connected || receiverCount === 0 || commandPending;
  }

  function connect(force = false) {
    clearTimeout(reconnectTimer);
    if (!navigator.onLine) {
      connectionLabel.textContent = 'Sem conexão';
      return;
    }
    if (socket && !force && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
    if (socket && force) socket.close();
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(`${scheme}//${location.host}/ws?role=control`);
    const currentSocket = socket;
    lastPongAt = Date.now();
    render();

    socket.addEventListener('open', () => {
      if (socket !== currentSocket) return;
      lastPongAt = Date.now();
      clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (socket !== currentSocket || currentSocket.readyState !== WebSocket.OPEN) return;
        if (Date.now() - lastPongAt > 65000) {
          currentSocket.close();
          return;
        }
        currentSocket.send('ping');
      }, 30000);
      render();
    });
    socket.addEventListener('message', (event) => {
      if (socket !== currentSocket) return;
      if (event.data === 'pong') {
        lastPongAt = Date.now();
        return;
      }
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.type === 'status' && Number.isInteger(message.receivers)) {
        receiverCount = message.receivers;
        render();
      }
    });
    socket.addEventListener('close', (event) => {
      if (socket !== event.currentTarget) return;
      socket = null;
      clearInterval(heartbeatTimer);
      receiverCount = 0;
      render();
      reconnectTimer = setTimeout(connect, 1200);
    });
    socket.addEventListener('error', () => socket.close());
  }

  async function sendCommand(type) {
    if (commandPending || socket?.readyState !== WebSocket.OPEN) return;
    commandPending = true;
    render();
    feedback.textContent = type === 'trigger' ? 'Enviando comando…' : 'Encerrando vídeo…';
    try {
      socket.send(JSON.stringify({ type }));
      feedback.textContent = type === 'trigger' ? 'Comando enviado para a tela.' : 'Comando de encerramento enviado.';
    } catch {
      feedback.textContent = 'Falha ao enviar. Tente novamente.';
    } finally {
      commandPending = false;
      render();
    }
  }

  triggerButton.addEventListener('click', () => sendCommand('trigger'));
  stopButton.addEventListener('click', () => {
    if (window.confirm('Encerrar o vídeo agora?')) sendCommand('stop');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) connect(true);
  });
  window.addEventListener('online', () => connect(true));
  window.addEventListener('pageshow', () => connect(true));
  connect();
})();

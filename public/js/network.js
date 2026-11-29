const TOKEN_KEY = 'alan-kapmacali-token';

export class Network {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.connected = false;
    this.joined = false;
    this.reconnectTimer = null;
    this.closedByUser = false;
    this.lastPing = Date.now();
    this.latency = 0;
    this.token = localStorage.getItem(TOKEN_KEY) || '';
  }

  static url() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${location.host}/ws`;
  }

  connect() {
    this.closedByUser = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    const ws = new WebSocket(Network.url());
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.handlers.onOpen?.();
      this.lastPing = Date.now();
      ws.send(JSON.stringify({ type: 'ping', t: this.lastPing }));
    };

    ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch (_) { return; }
      switch (msg.type) {
        case 'pong':
          this.latency = Date.now() - (msg.t || Date.now());
          break;
        case 'status':
          this.handlers.onStatus?.(msg.servers);
          break;
        case 'welcome':
          this.joined = true;
          if (msg.self.token) {
            this.token = msg.self.token;
            localStorage.setItem(TOKEN_KEY, msg.self.token);
          }
          this.handlers.onWelcome?.(msg);
          break;
        case 'snapshot':
          this.handlers.onSnapshot?.(msg);
          break;
        case 'capture':
          this.handlers.onCapture?.(msg);
          break;
        case 'death':
          this.handlers.onDeath?.(msg);
          break;
        case 'wipe':
          this.handlers.onWipe?.(msg);
          break;
        case 'error':
          this.handlers.onError?.(msg.text);
          break;
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.joined = false;
      this.handlers.onClose?.();
      if (!this.closedByUser) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 1800);
      }
    };

    ws.onerror = () => { try { ws.close(); } catch (_) { /* yok */ } };
  }

  join(serverId, name, color) {
    if (!this.connected) return false;
    this.ws.send(JSON.stringify({ type: 'join', serverId, name, color, token: this.token }));
    return true;
  }

  sendInput(input) {
    if (!this.connected || !this.joined) return;
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'input', input }));
    }
  }

  ping() {
    if (this.connected && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'ping', t: Date.now() }));
    }
  }

  leave() {
    this.closedByUser = true;
    clearTimeout(this.reconnectTimer);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave' }));
      this.ws.close(1000);
    }
  }
}

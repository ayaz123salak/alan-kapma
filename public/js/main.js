import { Game } from './game.js';
import { Network } from './network.js';
import { UI } from './ui.js';

const canvas = document.getElementById('game-canvas');
const ui = new UI();
window.__ui = ui;
let game = null;
let pendingJoin = null;

function requestLock() {
  if (!game) return;
  try {
    const result = canvas.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch (_) { /* tarayici kilidi desteklemeyebilir */ }
}

const network = new Network({
  onOpen: () => {
    ui.setStatus(null);
    if (pendingJoin) {
      const request = pendingJoin;
      pendingJoin = null;
      network.join(request.serverId, request.name, request.color);
    }
  },
  onStatus: (servers) => ui.setStatus(servers),
  onWelcome: (welcome) => {
    if (game) { game.dispose(); game = null; }
    game = new Game(canvas, welcome, network);
    ui.showHUD(welcome);
    game.onStats = (tiles) => ui.updateStats(tiles);
    game.onFps = (fps) => ui.setFps(fps);
    game.onMinimap = (territory, players, selfId, trails) => {
      territory.drawMinimap(document.getElementById('minimap'), players, selfId, trails);
    };
    ui.setLocked(false);
    window.__game = game;
    requestLock();
  },
  onSnapshot: (snapshot) => game?.onSnapshot(snapshot),
  onCapture: (event) => {
    game?.onCapture(event);
    if (event.playerId === game?.self.id) {
      if (event.count > 0) ui.showCapture(`+${event.count} KARE ELE GEÇİRİLDİ`);
    } else if (event.count > 0) {
      const owner = game?.owners[event.playerId];
      ui.showNotice(`${owner?.name || 'Bir oyuncu'} ${event.count} kare kapladı`);
    }
  },
  onDeath: (event) => {
    game?.onDeath(event);
    if (event.victimId === game?.self.id) {
      ui.showCapture('ÇİZGİNE BASILDI — ÖLDÜN!');
    } else {
      ui.showNotice(`${event.killerName} bir oyuncunun çizgisini bozdu`);
    }
  },
  onWipe: (event) => game?.onWipe(event),
  onError: (text) => ui.showNotice(text),
  onClose: () => {
    ui.setOffline();
    if (!game) return;
    game.dispose();
    game = null;
    window.__game = null;
    ui.showMenu();
    ui.showNotice('Sunucu bağlantısı kesildi. Tekrar sunucu seç.');
  }
});

function leaveGame() {
  if (document.pointerLockElement) document.exitPointerLock?.();
  network.leave();
  if (game) { game.dispose(); game = null; }
  ui.showMenu();
}

ui.initMenu({
  onJoin: ({ serverId, name, color }) => {
    ui.showNotice('Sunucuya bağlanılıyor…');
    if (network.connected) network.join(serverId, name, color);
    else { pendingJoin = { serverId, name, color }; network.connect(); }
  },
  onLeave: leaveGame,
  onResume: requestLock
});

canvas.addEventListener('click', () => {
  if (game && document.pointerLockElement !== canvas) requestLock();
});

document.addEventListener('pointerlockchange', () => {
  if (game) ui.setLocked(document.pointerLockElement === canvas);
});

network.connect();
setInterval(() => network.ping(), 15000);

// PWA: masaustune / ana ekrana kurulum
const installButton = document.getElementById('install-button');
const installHint = document.getElementById('install-hint');
let installPrompt = null;

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installText = isIOS
  ? 'iPhone: Safari → Paylaş → Ana Ekrana Ekle'
  : 'Android: Chrome menüsü → Uygulamayı yükle / Ana ekrana ekle';

// Buton her zaman durur; destekleniyorsa gerçek kurulum, desteklenmiyorsa yol gösterir.
installButton.classList.remove('hidden');
if (!navigator.standalone) {
  installHint.textContent = installText;
  installHint.classList.remove('hidden');
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
});

installButton.addEventListener('click', async () => {
  if (!installPrompt) {
    ui.showNotice(installText);
    return;
  }
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  if (outcome === 'accepted') {
    installButton.classList.add('hidden');
    installHint.classList.add('hidden');
  }
  installPrompt = null;
});

window.addEventListener('appinstalled', () => installButton.classList.add('hidden'));

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

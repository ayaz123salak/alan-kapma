import { COLORS } from './config.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.menu = $('menu');
    this.hud = $('hud');
    this.nameInput = $('player-name');
    this.nameError = $('name-error');
    this.playButton = $('play-button');
    this.colorPicker = $('color-picker');
    this.selectedServer = null;
    this.selectedColor = COLORS[0];
    this.captureTimer = null;
    this.noticeTimer = null;
  }

  initMenu({ onJoin, onLeave, onResume }) {
    const savedName = localStorage.getItem('alan-kapmacali-name') || '';
    this.nameInput.value = savedName;
    const savedColor = localStorage.getItem('alan-kapmacali-color');
    if (COLORS.includes(savedColor)) this.selectedColor = savedColor;
    document.documentElement.style.setProperty('--snake', this.selectedColor);

    COLORS.forEach((color) => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'color-swatch' + (color === this.selectedColor ? ' active' : '');
      swatch.style.background = color;
      swatch.title = color;
      swatch.addEventListener('click', () => {
        this.selectedColor = color;
        localStorage.setItem('alan-kapmacali-color', color);
        document.documentElement.style.setProperty('--snake', color);
        this.colorPicker.querySelectorAll('.color-swatch').forEach(el => el.classList.remove('active'));
        swatch.classList.add('active');
      });
      this.colorPicker.appendChild(swatch);
    });

    document.querySelectorAll('.server-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.selectedServer = Number(card.dataset.server);
        document.querySelectorAll('.server-card').forEach(el => el.classList.remove('selected'));
        card.classList.add('selected');
        this.updatePlayButton();
      });
    });

    this.nameInput.addEventListener('input', () => {
      this.nameError.textContent = '';
      this.updatePlayButton();
    });
    this.nameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !this.playButton.disabled) this.playButton.click();
    });
    this.playButton.addEventListener('click', () => this.join(onJoin));
    $('leave-button').addEventListener('click', onLeave);
    $('resume-button').addEventListener('click', onResume);
  }

  join(onJoin) {
    const name = this.nameInput.value.trim();
    if (name.length < 2) {
      this.nameError.textContent = 'En az 2 karakter gir.';
      this.nameInput.focus();
      return;
    }
    if (!this.selectedServer) {
      this.nameError.textContent = 'Önce bir sunucu seç.';
      return;
    }
    localStorage.setItem('alan-kapmacali-name', name);
    onJoin({ serverId: this.selectedServer, name, color: this.selectedColor });
  }

  updatePlayButton() {
    this.playButton.disabled = !(this.selectedServer && this.nameInput.value.trim().length >= 2);
  }

  setStatus(servers) {
    if (!servers) return;
    for (const id of [1, 2]) {
      const element = $('count-' + id);
      if (element) element.textContent = servers[id]?.players ?? '—';
    }
    const badge = $('connection-badge');
    badge.classList.remove('offline');
    badge.classList.add('online');
    badge.querySelector('span').textContent = 'Sunucular çevrimiçi';
  }

  setOffline(text = 'Bağlantı yok — yeniden deneniyor…') {
    const badge = $('connection-badge');
    badge.classList.remove('online');
    badge.classList.add('offline');
    badge.querySelector('span').textContent = text;
  }

  showHUD(welcome) {
    this.menu.classList.add('hidden');
    this.hud.classList.remove('hidden');
    $('hud-name').textContent = welcome.self.name;
    $('hud-color').style.background = welcome.self.color;
    $('hud-color').style.color = welcome.self.color;
    document.documentElement.style.setProperty('--snake', welcome.self.color);
    $('hud-server').textContent = welcome.server.name.replace('SERVER', 'SERVER ');
    $('hud-tiles').textContent = '0';
    $('hud-percent').textContent = '0%';
    this.totalTiles = welcome.server.totalTiles;
  }

  showMenu() {
    this.hud.classList.add('hidden');
    this.menu.classList.remove('hidden');
    this.setLocked(false);
  }

  updateStats(tiles) {
    if (!this.totalTiles) return;
    $('hud-tiles').textContent = String(tiles);
    $('hud-percent').textContent = (tiles / this.totalTiles * 100).toFixed(1) + '%';
  }

  setFps(fps) { $('hud-fps').textContent = String(fps); }

  showCapture(text) {
    const toast = $('capture-toast');
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(this.captureTimer);
    this.captureTimer = setTimeout(() => toast.classList.remove('show'), 2100);
  }

  showNotice(text) {
    const notice = $('notice');
    notice.textContent = text;
    notice.classList.add('show');
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => notice.classList.remove('show'), 2600);
  }

  setLocked(locked) {
    $('lock-overlay').classList.toggle('hidden', locked);
    $('crosshair').classList.toggle('hidden', !locked);
  }
}

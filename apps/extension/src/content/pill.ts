import type { RecorderState } from '@vinxa/shared';

const HOST_ID = 'vinxa-live-pill-host';

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const sec = String(totalSec % 60).padStart(2, '0');
  return `${min}:${sec}`;
}

function initPill() {
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .pill {
      position: fixed; left: 20px; bottom: 20px; height: 44px;
      pointer-events: auto; user-select: none;
      display: inline-flex; align-items: center; gap: 10px;
      padding: 0 12px; border-radius: 9999px;
      background: rgba(17, 20, 28, 0.94); color: #f8fafc;
      border: 1px solid #2b3242;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
      font-family: system-ui, -apple-system, sans-serif; font-size: 13px;
      cursor: grab;
    }
    .pill.collapsed { width: 44px; padding: 0; justify-content: center; }
    .dot { width: 10px; height: 10px; border-radius: 9999px; background: #ef4444; flex-shrink: 0; }
    .dot.paused { background: #f59e0b; }
    .time { font-variant-numeric: tabular-nums; font-weight: 600; }
    button {
      background: #1e2430; color: #e2e8f0; border: none;
      border-radius: 9999px; padding: 5px 10px; font-size: 12px;
      font-weight: 600; cursor: pointer;
    }
    button.stop { background: #ef4444; color: #fff; }
  `;

  const pill = document.createElement('div');
  pill.className = 'pill';
  const dot = document.createElement('span');
  dot.className = 'dot';
  const timeEl = document.createElement('span');
  timeEl.className = 'time';
  timeEl.textContent = 'REC 00:00';

  const pauseBtn = document.createElement('button');
  pauseBtn.textContent = 'Pause';
  const stopBtn = document.createElement('button');
  stopBtn.className = 'stop';
  stopBtn.textContent = 'Stop';
  const collapseBtn = document.createElement('button');
  collapseBtn.textContent = '–';
  collapseBtn.title = 'Collapse';

  pill.append(dot, timeEl, pauseBtn, stopBtn, collapseBtn);
  shadow.append(style, pill);
  document.documentElement.append(host);

  let currentPhase: RecorderState['phase'] = 'recording';
  let startedAtWall: number | undefined = Date.now();
  let collapsed = false;

  const updateUi = (state: RecorderState) => {
    currentPhase = state.phase;
    startedAtWall = state.startedAtWall;
    if (state.phase === 'idle' || state.phase === 'stopped') {
      host.remove();
      return;
    }
    const paused = state.phase === 'paused';
    dot.className = paused ? 'dot paused' : 'dot';
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    const ms = !paused && startedAtWall ? Date.now() - startedAtWall : state.elapsedMs;
    timeEl.textContent = `${paused ? 'PAUSED' : 'REC'} ${formatElapsed(ms)}`;
  };

  pauseBtn.onclick = () => {
    void chrome.runtime.sendMessage({ t: currentPhase === 'paused' ? 'RESUME' : 'PAUSE' });
  };
  stopBtn.onclick = () => {
    void chrome.runtime.sendMessage({ t: 'STOP' });
  };
  collapseBtn.onclick = () => {
    collapsed = !collapsed;
    pill.className = collapsed ? 'pill collapsed' : 'pill';
    timeEl.style.display = collapsed ? 'none' : '';
    pauseBtn.style.display = collapsed ? 'none' : '';
    stopBtn.style.display = collapsed ? 'none' : '';
    collapseBtn.style.display = collapsed ? 'none' : '';
  };
  dot.onclick = () => {
    if (collapsed) collapseBtn.click();
  };

  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;
  pill.onpointerdown = (ev) => {
    if ((ev.target as HTMLElement).tagName === 'BUTTON') return;
    dragging = true;
    const rect = pill.getBoundingClientRect();
    offsetX = ev.clientX - rect.left;
    offsetY = ev.clientY - rect.top;
    pill.setPointerCapture(ev.pointerId);
  };
  pill.onpointermove = (ev) => {
    if (!dragging) return;
    pill.style.left = `${Math.max(8, Math.min(window.innerWidth - 60, ev.clientX - offsetX))}px`;
    pill.style.top = `${Math.max(8, Math.min(window.innerHeight - 52, ev.clientY - offsetY))}px`;
    pill.style.bottom = 'auto';
  };
  pill.onpointerup = () => {
    dragging = false;
  };

  const ticker = window.setInterval(() => {
    if (!host.isConnected) {
      window.clearInterval(ticker);
      return;
    }
    if (currentPhase === 'recording' && startedAtWall) {
      timeEl.textContent = `REC ${formatElapsed(Date.now() - startedAtWall)}`;
    }
  }, 1000);

  chrome.runtime.onMessage.addListener((msg: unknown) => {
    if (!msg || typeof msg !== 'object' || !('t' in msg)) return;
    const typed = msg as { t: unknown; state?: RecorderState };
    if (typed.t === 'STATE' && typed.state) {
      updateUi(typed.state);
    } else if (typed.t === 'STOPPED') {
      host.remove();
    }
  });

  void chrome.runtime.sendMessage({ t: 'GET_STATE' }).then((res: unknown) => {
    if (res && typeof res === 'object' && 'state' in res) {
      const s = (res as { state: { recorder?: RecorderState } }).state;
      if (s?.recorder) updateUi(s.recorder);
    }
  });
}

initPill();

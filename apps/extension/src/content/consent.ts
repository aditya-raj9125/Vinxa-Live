import { CONSENT_VERSION } from '@vinxa/shared';

const HOST_ID = 'vinxa-live-consent-host';
const ACK_KEY = 'vinxa_hotkey_consent_ack';

async function initConsentOverlay() {
  if (document.getElementById(HOST_ID)) return;

  const stored = await chrome.storage.local.get(ACK_KEY);
  const alreadyAcked = stored[ACK_KEY] === CONSENT_VERSION;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:auto;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .backdrop {
      position: fixed; inset: 0;
      background: rgba(9, 11, 16, 0.65);
      display: flex; align-items: center; justify-content: center;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .card {
      width: 340px; border-radius: 14px; padding: 20px;
      background: #141820; color: #f8fafc;
      border: 1px solid #262c3a;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    h2 { margin: 0 0 6px; font-size: 16px; }
    p { margin: 0 0 12px; font-size: 13px; color: #94a3b8; line-height: 1.45; }
    label { display: flex; gap: 8px; align-items: flex-start; font-size: 12px; color: #cbd5e1; margin-bottom: 14px; cursor: pointer; }
    .row { display: flex; gap: 8px; justify-content: flex-end; }
    button {
      border-radius: 8px; padding: 8px 12px; font-size: 13px; font-weight: 600; cursor: pointer; border: none;
    }
    .cancel { background: #1e2430; color: #cbd5e1; }
    .start { background: #6366f1; color: #ffffff; }
    .start:disabled { opacity: 0.45; cursor: not-allowed; }
    .ring { font-variant-numeric: tabular-nums; font-weight: 700; color: #f87171; }
  `;

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  const card = document.createElement('div');
  card.className = 'card';

  const title = document.createElement('h2');
  title.textContent = 'Start Vinxa Live recording?';

  const desc = document.createElement('p');
  let seconds = 3;
  const countdownSpan = document.createElement('span');
  countdownSpan.className = 'ring';
  countdownSpan.textContent = `${seconds}s`;

  if (alreadyAcked) {
    desc.append('Recording this tab and your microphone in ', countdownSpan, '. Press Esc to cancel.');
  } else {
    desc.textContent = 'Confirm once before using the hotkey to capture this tab and your microphone.';
  }

  const checkLabel = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = alreadyAcked;
  const checkText = document.createElement('span');
  checkText.textContent = 'I will let everyone know this call is being transcribed.';
  checkLabel.append(checkbox, checkText);

  const row = document.createElement('div');
  row.className = 'row';
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'cancel';
  cancelBtn.textContent = 'Cancel (Esc)';
  const startBtn = document.createElement('button');
  startBtn.className = 'start';
  startBtn.textContent = 'Start now (Enter)';
  startBtn.disabled = !checkbox.checked;
  row.append(cancelBtn, startBtn);

  card.append(title, desc, checkLabel, row);
  backdrop.append(card);
  shadow.append(style, backdrop);
  document.documentElement.append(host);

  let timer: number | undefined;

  const cleanup = () => {
    if (timer !== undefined) window.clearInterval(timer);
    window.removeEventListener('keydown', onKeyDown, true);
    host.remove();
  };

  const confirmStart = async () => {
    if (!checkbox.checked) return;
    if (!alreadyAcked) {
      await chrome.storage.local.set({ [ACK_KEY]: CONSENT_VERSION });
    }
    cleanup();
    await chrome.runtime.sendMessage({
      t: 'START',
      mode: 'tab_mic',
      roomMode: false,
      consent: { method: 'hotkey_countdown', announceCopied: false },
    });
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      cleanup();
    } else if (ev.key === 'Enter' && checkbox.checked) {
      ev.preventDefault();
      void confirmStart();
    }
  };

  checkbox.onchange = () => {
    startBtn.disabled = !checkbox.checked;
  };
  cancelBtn.onclick = cleanup;
  startBtn.onclick = () => void confirmStart();
  window.addEventListener('keydown', onKeyDown, true);

  if (alreadyAcked) {
    timer = window.setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        void confirmStart();
      } else {
        countdownSpan.textContent = `${seconds}s`;
      }
    }, 1000);
  }
}

void initConsentOverlay();

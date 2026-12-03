const root = document.getElementById('root');

function renderMessage(title: string, body: string, retry = false) {
  if (!root) return;
  root.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.style.cssText =
    'font-family:system-ui,-apple-system,sans-serif;max-width:420px;margin:64px auto;padding:24px;border:1px solid #334155;border-radius:12px;';
  const h1 = document.createElement('h1');
  h1.style.cssText = 'font-size:18px;margin:0 0 8px;';
  h1.textContent = title;
  const p = document.createElement('p');
  p.style.cssText = 'font-size:14px;line-height:1.5;margin:0 0 16px;opacity:0.85;';
  p.textContent = body;
  wrap.append(h1, p);
  if (retry) {
    const btn = document.createElement('button');
    btn.textContent = 'Allow microphone';
    btn.style.cssText =
      'padding:8px 14px;border-radius:8px;border:none;background:#6366f1;color:#fff;font-weight:600;cursor:pointer;';
    btn.onclick = () => void requestMic();
    wrap.append(btn);
  }
  root.append(wrap);
}

async function requestMic() {
  renderMessage('Microphone access', 'Approve the browser prompt to let Vinxa Live capture your voice.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
    await chrome.runtime.sendMessage({ t: 'MIC_PERMISSION_GRANTED' }).catch(() => {});
    renderMessage('Microphone ready', 'You can close this tab now.');
    window.setTimeout(() => window.close(), 600);
  } catch {
    renderMessage(
      'Microphone blocked',
      'Chrome or Edge blocked microphone access. Allow it in the address bar, then click retry.',
      true,
    );
  }
}

void requestMic();

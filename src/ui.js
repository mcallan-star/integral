export function readInputs() {
  return {
    fx: document.getElementById('fx').value,
    xa: document.getElementById('xa').value,
    xb: document.getElementById('xb').value,
    gy: document.getElementById('gy').value,
    ya: document.getElementById('ya').value,
    yb: document.getElementById('yb').value,
  };
}

export function onClickCompute(handler) {
  document.getElementById('go').addEventListener('click', handler);
}

export function setReady(ready, msg = "") {
  const btn = document.getElementById('go');
  const status = document.getElementById('status');
  btn.disabled = !ready;
  status.textContent = msg || (ready ? "Ready." : "Loading…");
}

export function renderOk(text) {
  const out = document.getElementById('out');
  out.classList.remove('error');
  out.textContent = text;
}

export function renderError(text) {
  const out = document.getElementById('out');
  out.classList.add('error');
  out.textContent = text;
}

import { onClickCompute, readInputs, renderOk, renderError, setReady } from './ui.js';
import { ensurePyodide, integrateSeparableWithSympy } from './integrate.js';

// Boot: load Pyodide/SymPy, then enable button
(async () => {
  try {
    await ensurePyodide();
    setReady(true, "Python (SymPy) loaded.");
  } catch (e) {
    setReady(false, "Failed to load Pyodide/SymPy.");
    console.error(e);
  }
})();

async function handleCompute() {
  const p = readInputs();
  renderOk("Working…");

  try {
    const res = await integrateSeparableWithSympy(p);
    if (!res.ok) {
      renderError(`Result: ${res.reason}\n\n${res.steps.join('\n')}`);
      return;
    }
    renderOk(`Value: ${res.value}\n\n${res.steps.join('\n')}`);
  } catch (err) {
    renderError(`Error: ${err.message}`);
  }
}

onClickCompute(handleCompute);

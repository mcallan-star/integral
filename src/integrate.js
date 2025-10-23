let pyodideReady = null;

/** Load Pyodide + SymPy once and cache the instance. */
export async function ensurePyodide() {
  if (pyodideReady) return pyodideReady;

  pyodideReady = (async () => {
    // Load Pyodide runtime
    const { loadPyodide } = await import("https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.mjs");
    const py = await loadPyodide({      // ~few seconds on first load
      indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/",
    }); 
    // Make sure SymPy is available
    await py.loadPackage("sympy");   // even on "full", this guarantees it’s ready

    // SymPy is included in "full" image; import it explicitly
    await py.runPythonAsync(`
from sympy import *
x, y = symbols('x y', real=True)
    `.trim());
    return py;
  })();

  return pyodideReady;
}

/** Normalize JS bound string to SymPy bound object. */
function toSympyBoundStr(s) {
  const t = String(s).trim().toLowerCase();
  if (t === 'inf' || t === '+inf' || t === 'infty' || t === '+infty') return 'oo';
  if (t === '-inf' || t === '-infty') return '-oo';
  // numeric literal (int/float); SymPy accepts e.g. 3.14, -2
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(t)) {
    throw new Error(`Bad bound: "${s}"`);
  }
  return t;
}

/** Minimal sanitizer to map allowed tokens to SymPy safely. */
/** Allow numbers, + - * / ^ (→ **), parentheses, the chosen variable, and sin/cos/exp. */
function sanitizeExpr(expr, variable) {
  const raw = String(expr).trim();
  const s = raw.replace(/\s+/g, '').replace(/\^/g, '**'); // ^ → ** for SymPy

  // 1) Only these characters overall
  if (/[^0-9A-Za-z_\+\-\*\/\.\(\)]/.test(s)) {
    throw new Error(`Unsupported character in expression: "${expr}"`);
  }

  // 2) Only allow these identifiers (names): the variable, sin, cos, exp, pi, E
  const allowed = new Set([variable, 'sin', 'cos', 'exp', 'pi', 'E']);
  const idents = s.match(/[A-Za-z_]\w*/g) || [];
  for (const id of idents) {
    if (!allowed.has(id)) {
      throw new Error(`Unsupported token "${id}" in expression: "${expr}"`);
    }
  }

  // 3) Nice-to-have: don’t allow both x and y in the same single-var box
  const other = variable === 'x' ? 'y' : 'x';
  if (idents.includes(other)) {
    throw new Error(`Please use only ${variable} in the ${variable}-expression.`);
  }

  return s;
}


/**
 * Evaluate ∬ f(x)*g(y) dx dy over [xa,xb]×[ya,yb] with SymPy.
 * Returns { ok: true, value, steps } or { ok: false, reason, steps }.
 */
export async function integrateSeparableWithSympy({ fx, xa, xb, gy, ya, yb }) {
  const py = await ensurePyodide();

  const fxSafe = sanitizeExpr(fx, 'x');
  const gySafe = sanitizeExpr(gy, 'y');
  const xaS = toSympyBoundStr(xa);
  const xbS = toSympyBoundStr(xb);
  const yaS = toSympyBoundStr(ya);
  const ybS = toSympyBoundStr(yb);

  const code = `
from sympy import *
x, y = symbols('x y', real=True)
fx = sympify("${fxSafe}", locals={'x':x, 'sin':sin, 'cos':cos, 'exp':exp})
gy = sympify("${gySafe}", locals={'y':y, 'sin':sin, 'cos':cos, 'exp':exp})
expr = fx*gy

xa = ${xaS}
xb = ${xbS}
ya = ${yaS}
yb = ${ybS}

# Try full double integral directly
try:
    I = integrate(expr, (x, xa, xb), (y, ya, yb))
    divergent = I.has(oo) or I.has(-oo) or I.has(zoo)
    result = {'diverges': bool(divergent), 'value': str(I), 'path': 'double'}
except Exception as e:
    # Fallback: separate if possible (SymPy can often factor)
    try:
        fx_only = integrate(fx, (x, xa, xb))
        gy_only = integrate(gy, (y, ya, yb))
        I2 = fx_only * gy_only
        divergent = I2.has(oo) or I2.has(-oo) or I2.has(zoo)
        result = {'diverges': bool(divergent), 'value': str(I2), 'path': 'product'}
    except Exception as e2:
        result = {'error': str(e2)}

result
  `.trim();

  const pyResult = await py.runPythonAsync(code);

  const steps = [];
  steps.push(`Built expr = f(x)*g(y) with SymPy.`);
  steps.push(`Bounds: x ∈ [${xa}, ${xb}], y ∈ [${ya}, ${yb}]`);

  if (pyResult && pyResult.get && pyResult.get('error')) {
    steps.push(`SymPy error: ${pyResult.get('error')}`);
    return { ok: false, reason: 'SymPy could not integrate this input.', steps };
  }

  const path = pyResult.get ? pyResult.get('path') : 'unknown';
  const value = pyResult.get ? pyResult.get('value') : String(pyResult);
  const diverges = pyResult.get ? Boolean(pyResult.get('diverges')) : false;

  steps.push(`Integration path: ${path}.`);
  if (diverges) {
    steps.push(`Detected divergence (∞/undefined in result).`);
    return { ok: false, reason: 'Diverges', steps };
  }
  steps.push(`SymPy result: ${value}`);
  return { ok: true, value, steps };
}

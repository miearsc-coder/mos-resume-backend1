/**
 * frontend/client.js
 *
 * Drop this script tag into your HTML (replacing the inline <script>):
 *   <script src="client.js"></script>
 *
 * This version calls YOUR backend instead of Anthropic directly.
 * No API keys in the browser. Payment gate enforced server-side.
 */

const API_BASE = 'http://localhost:3000'; // Change to your deployed URL in production

// ─── Token management ────────────────────────────────────────
// Tokens are stored in sessionStorage (cleared when tab closes)
// For "remember me" across sessions, use localStorage instead

function getToken() {
  return sessionStorage.getItem('mos_access_token');
}

function setToken(token) {
  sessionStorage.setItem('mos_access_token', token);
}

function clearToken() {
  sessionStorage.removeItem('mos_access_token');
}

// ─── Payment flow ────────────────────────────────────────────

async function startCheckout(plan = 'single') {
  try {
    const res = await fetch(`${API_BASE}/api/payments/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan }),
    });
    const data = await res.json();
    if (data.url) {
      window.location.href = data.url; // Redirect to Stripe Checkout
    } else {
      showError(data.error || 'Could not start checkout.');
    }
  } catch (err) {
    showError('Network error starting checkout. Is the server running?');
  }
}

// Called on success.html after Stripe redirects back
async function handlePaymentSuccess() {
  const params    = new URLSearchParams(window.location.search);
  const sessionId = params.get('session_id');
  if (!sessionId) return;

  try {
    const res  = await fetch(`${API_BASE}/api/payments/session/${sessionId}`);
    const data = await res.json();
    if (data.token) {
      setToken(data.token);
      // Redirect back to the main app
      window.location.href = '/index.html?paid=1';
    } else {
      showError(data.error || 'Could not verify payment.');
    }
  } catch (err) {
    showError('Could not verify payment. Please contact support.');
  }
}

// ─── Resume generation ───────────────────────────────────────

async function generateResume() {
  const btn      = document.getElementById('generateBtn');
  const errorEl  = document.getElementById('errorMsg');
  errorEl.style.display = 'none';

  // Collect form values
  const data = {
    branch:      document.getElementById('branch').value,
    mos:         document.getElementById('mos').value.trim(),
    mosTitle:    document.getElementById('mosTitle').value.trim(),
    rank:        document.getElementById('rank').value.trim(),
    years:       document.getElementById('years').value.trim(),
    duties:      document.getElementById('duties').value.trim(),
    deployments: document.getElementById('deployments').value.trim(),
    awards:      document.getElementById('awards').value.trim(),
    industry:    document.getElementById('industry').value,
    targetJob:   document.getElementById('targetJob').value.trim(),
    education:   document.getElementById('education').value.trim(),
    certs:       document.getElementById('certs').value.trim(),
    fullName:    document.getElementById('fullName').value.trim(),
    location:    document.getElementById('location').value.trim(),
    contact:     document.getElementById('contact').value.trim(),
  };

  if (!data.mos && !data.mosTitle) {
    return showError('Please enter an MOS code or job title.');
  }
  if (!data.duties) {
    return showError('Please describe your duties — this is the most important field!');
  }

  const token = getToken();
  if (!token) {
    // No token — prompt to pay
    showPaywall();
    return;
  }

  btn.disabled = true;
  startLoading();

  try {
    const res = await fetch(`${API_BASE}/api/resume/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    const json = await res.json();

    if (!res.ok) {
      // Token expired or invalid — clear it and show paywall
      if (res.status === 401 || res.status === 403) {
        clearToken();
        showPaywall();
        return;
      }
      throw new Error(json.error || `Server error ${res.status}`);
    }

    stopLoading();
    renderOutput(json.resume, data); // renderOutput defined in your main HTML script
    btn.disabled = false;

  } catch (err) {
    stopLoading();
    btn.disabled = false;
    showError('Error: ' + err.message);
    console.error(err);
  }
}

// ─── Paywall UI ──────────────────────────────────────────────

function showPaywall() {
  const placeholder = document.getElementById('placeholder');
  placeholder.style.display = 'flex';
  placeholder.innerHTML = `
    <div style="text-align:center;max-width:340px">
      <div style="font-size:36px;margin-bottom:16px">🎖</div>
      <h3 style="font-family:'Bebas Neue',sans-serif;letter-spacing:3px;color:var(--tan);font-size:1.4rem;margin-bottom:10px">
        UNLOCK YOUR RESUME
      </h3>
      <p style="font-size:0.85rem;color:var(--muted);margin-bottom:24px;line-height:1.6">
        Choose a plan to generate your civilian resume. Your service deserves a great second career.
      </p>
      <div style="display:flex;flex-direction:column;gap:10px">
        <button onclick="startCheckout('single')" style="
          background:var(--tan);color:var(--dark);border:none;
          font-family:'Bebas Neue',sans-serif;font-size:1rem;letter-spacing:2px;
          padding:14px 24px;cursor:pointer;transition:all 0.2s;
        ">
          ONE RESUME — $4.99
        </button>
        <button onclick="startCheckout('monthly')" style="
          background:transparent;color:var(--tan);border:1px solid var(--tan);
          font-family:'Bebas Neue',sans-serif;font-size:1rem;letter-spacing:2px;
          padding:14px 24px;cursor:pointer;transition:all 0.2s;
        ">
          UNLIMITED / MONTH — $9.99
        </button>
        <p style="font-size:0.72rem;color:var(--muted);margin-top:6px">
          Secured by Stripe · Cancel anytime
        </p>
      </div>
    </div>
  `;
}

// ─── On page load ────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // If returning from Stripe success redirect
  const params = new URLSearchParams(window.location.search);

  if (params.get('paid') === '1' && getToken()) {
    // Clean URL and show a success banner
    history.replaceState({}, '', '/index.html');
    const banner = document.createElement('div');
    banner.style.cssText = `
      position:fixed;top:0;left:0;right:0;
      background:var(--olive);color:var(--tan);
      font-family:'Courier Prime',monospace;font-size:0.8rem;letter-spacing:1px;
      text-align:center;padding:10px;z-index:999;
    `;
    banner.textContent = '✓ Payment confirmed — fill out the form and generate your resume!';
    document.body.prepend(banner);
    setTimeout(() => banner.remove(), 5000);
  }

  if (params.get('cancelled') === '1') {
    showError('Checkout cancelled. No charge was made.');
  }
});

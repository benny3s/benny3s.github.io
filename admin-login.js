/* 관리자 로그인 공용 (포털·자산·레이더·비서·부동산) — 베니브릿지 adminLogin 의 '새 기기 확인' 방식
   2026-12-11 UX 개편: 베니 비서앱 승인 안내 중심으로 정리 · 카운트다운/수동 확인 추가 · 비상 SMS 백업은 접이식(<details>)으로 숨김.
   bennyAdminLogin(app, pw) → 토큰. 등록된 기기면 바로 통과, 처음 보는 기기면 베니 비서앱(✅ 승인 → 내 관리자) 허용을 기다림.
   bennyAdminEnroll(app) — 이미 관리자로 로그인된 이 기기의 마지막 접속을 갱신.
   기기 id/열쇠는 같은 주소라 localStorage 'bennyAdminDevice' / 'bennyAdminDeviceKey' 공용 */
(function () {
  function devId() {
    try {
      let id = localStorage.getItem("bennyAdminDevice");
      if (!/^[A-Za-z0-9_-]{16,64}$/.test(id || "")) {
        id = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => ("0" + b.toString(16)).slice(-2)).join("");
        localStorage.setItem("bennyAdminDevice", id);
      }
      return id;
    } catch (e) { return ""; }
  }
  function devKey() { try { return localStorage.getItem("bennyAdminDeviceKey") || ""; } catch (e) { return ""; } }
  function saveKey(k) { if (k) { try { localStorage.setItem("bennyAdminDeviceKey", String(k)); } catch (e) {} } }
  function saveId(id) { if (/^[A-Za-z0-9_-]{16,64}$/.test(id || "")) { try { localStorage.setItem("bennyAdminDevice", id); } catch (e) {} } }
  function devName() {
    const ua = navigator.userAgent || "";
    const os = /iPhone/.test(ua) ? "아이폰" : /iPad/.test(ua) ? "아이패드" : /Android/.test(ua) ? "안드로이드" : /Macintosh/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows PC" : "기기";
    const br = /KAKAOTALK/i.test(ua) ? "카카오톡" : /SamsungBrowser/.test(ua) ? "삼성 인터넷" : /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
    return (os + " " + br).trim();
  }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function waitUi(first, dev, name, call) {
    return new Promise((resolve, reject) => {
      let done = false, timer = null, tickTimer = null, otpAc = null, checking = false;
      const deadline = Date.now() + 10 * 60 * 1000;
      const stopOtp = () => { if (otpAc) { otpAc.abort(); otpAc = null; } };
      const box = document.createElement("div");
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.setAttribute("aria-labelledby", "bnHoldTitle");
      box.setAttribute("style", "position:fixed;inset:0;background:var(--bn-overlay,rgba(0,0,0,.48));display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px;");
      const t = first.smsTargets || [];
      const btnCss = "min-height:42px;padding:8px 14px;border-radius:10px;border:1px solid var(--bn-line,#d8d8d4);background:var(--bn-surface,#fff);color:var(--bn-ink,#222);font:600 13.5px/1.35 inherit;cursor:pointer;";
      const priCss = "min-height:42px;padding:8px 14px;border-radius:10px;border:1px solid var(--bn-accent,#287047);background:var(--bn-accent,#287047);color:#fff;font:600 13.5px/1.35 inherit;cursor:pointer;";
      box.innerHTML =
        '<div style="background:var(--bn-surface,#fff);color:var(--bn-ink,#222);max-width:440px;width:100%;border-radius:18px;padding:22px;font:14.5px/1.55 var(--bn-font,system-ui,sans-serif);box-shadow:0 14px 36px rgba(0,0,0,.22);">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">' +
            '<h3 id="bnHoldTitle" style="margin:0;font-size:17.5px;font-weight:800;">🔐 새 기기 관리자 승인</h3>' +
            '<span style="font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;background:var(--bn-fill,#f2f2ef);color:var(--bn-ink-2,#555);">' + esc(name) + '</span>' +
          '</div>' +
          '<div style="background:var(--bn-bg,#f7f7f4);border:1px solid var(--bn-line,#e5e5e0);border-radius:12px;padding:12px 14px;margin-bottom:12px;font-size:13.5px;color:var(--bn-ink,#222);">' +
            '<div style="font-weight:700;margin-bottom:6px;">핸드폰에서 승인해 주세요</div>' +
            '<ol style="margin:0;padding-left:18px;color:var(--bn-ink-2,#444);">' +
              '<li style="margin-bottom:4px;"><b>베니 비서앱</b> 알림을 누르거나 <b>승인 · 기기 관리 → 내 관리자</b>로 들어가세요.</li>' +
              '<li><b>[이 기기 허용]</b>을 누르면 이 화면이 <b>자동으로 로그인</b>됩니다.</li>' +
            '</ol>' +
            '<div style="margin-top:8px;font-size:12px;color:var(--bn-ink-3,#777);">한 번 허용하면 이 브라우저는 등록되어 다음부터는 바로 열려요.</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:10px;background:var(--bn-ok-soft,#edf7f1);color:var(--bn-accent-strong,#1e5a38);font-size:13px;font-weight:600;margin-bottom:12px;">' +
            '<span data-msg role="status" aria-live="polite">⏳ 승인 대기 중 · 남은 시간 10:00</span>' +
            '<button type="button" data-check style="' + btnCss + 'min-height:34px;padding:4px 10px;font-size:12.5px;">지금 확인</button>' +
          '</div>' +
          (t.length
            ? '<details style="margin-bottom:12px;border:1px solid var(--bn-line,#e5e5e0);border-radius:10px;padding:8px 12px;background:var(--bn-surface,#fff);">' +
                '<summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--bn-ink-2,#555);user-select:none;">📱 폰 앱을 못 쓸 때 · 문자(SMS) 6자리로 비상 인증</summary>' +
                '<p style="margin:8px 0 8px;font-size:12.5px;color:var(--bn-ink-3,#666);">집 PC가 꺼져 있거나 베니 비서앱 알림이 안 올 때만 비상용으로 사용하세요.</p>' +
                '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
                  t.map((x, i) => '<button type="button" data-sms="' + i + '" style="' + btnCss + 'min-height:36px;padding:6px 10px;font-size:12.5px;">문자 받기 (' + esc(x) + ')</button>').join("") +
                '</div>' +
                '<form data-otp-form method="post" action="#" style="display:none;margin-top:10px;padding-top:10px;border-top:1px solid var(--bn-line,#eee);">' +
                  '<label for="bnOtpIn" style="display:block;font-weight:600;font-size:12.5px;margin-bottom:4px;">문자로 받은 숫자 6자리</label>' +
                  '<div style="display:flex;gap:8px;align-items:center;">' +
                    '<input id="bnOtpIn" data-in type="text" name="otp" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" required placeholder="000000" style="width:140px;min-height:42px;padding:8px 12px;font:700 16px/1.3 ui-monospace,monospace;letter-spacing:.2em;border:1px solid var(--bn-line,#ccc);border-radius:8px;background:var(--bn-surface,#fff);color:var(--bn-ink,#222);">' +
                    '<button type="submit" data-ok style="' + priCss + '">인증 확인</button>' +
                  '</div>' +
                '</form>' +
                '<p data-sms-msg role="status" aria-live="polite" style="margin:8px 0 0;font-size:12.5px;color:var(--bn-ink-2,#555);"></p>' +
              '</details>'
            : "") +
          '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
            '<button type="button" data-cancel style="' + btnCss + '">취소</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(box);
      const msgEl = box.querySelector("[data-msg]");
      const smsMsgEl = box.querySelector("[data-sms-msg]");
      let statusNote = "";
      const fmtRem = () => {
        const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        const m = Math.floor(s / 60), r = s % 60;
        return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
      };
      const paintStatus = () => {
        if (done) return;
        msgEl.textContent = statusNote || ("⏳ 승인 대기 중 · 남은 시간 " + fmtRem());
      };
      const msg = (s, isSms) => {
        if (isSms && smsMsgEl) { smsMsgEl.textContent = s; return; }
        statusNote = s;
        paintStatus();
      };
      const finish = (err, tok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearInterval(tickTimer);
        stopOtp();
        box.remove();
        err ? reject(err) : resolve(tok);
      };
      const ask = extra => call(Object.assign({ holdId: first.holdId, pollKey: first.pollKey, deviceId: dev }, extra || {})).then(x => {
        saveId(x.deviceId);
        saveKey(x.deviceKey);
        if (x.token) finish(null, x.token);
        return x;
      });
      const isTransient = e => {
        const c = String((e && e.code) || "");
        return !navigator.onLine || /unavailable|internal|network|fetch/i.test(c + " " + ((e && e.message) || ""));
      };
      const poll = (manual) => {
        if (done || checking) return;
        checking = true;
        clearTimeout(timer);
        if (manual) msg("🔄 승인 여부 확인 중…");
        ask().then(() => {
          checking = false;
          if (!done) {
            if (manual) { statusNote = ""; paintStatus(); }
            timer = setTimeout(() => poll(false), 3000);
          }
        }).catch(e => {
          checking = false;
          if (done) return;
          if (isTransient(e)) {
            msg("연결이 잠깐 끊겼어요 — 다시 확인 중…");
            timer = setTimeout(() => poll(false), 3000);
            return;
          }
          finish(new Error((e && e.message) || "확인하지 못했어요."));
        });
      };
      const otpForm = box.querySelector("[data-otp-form]"), otpIn = box.querySelector("[data-in]");
      const startOtp = () => {
        if (!otpIn || !("OTPCredential" in window)) return;
        stopOtp();
        const ac = new AbortController(); otpAc = ac;
        navigator.credentials.get({ otp: { transport: ["sms"] }, signal: ac.signal }).then(otp => {
          if (!otp || done) return;
          otpIn.value = otp.code;
          if (otpForm) otpForm.requestSubmit();
        }).catch(() => {});
      };
      box.querySelector("[data-check]").onclick = () => poll(true);
      box.querySelector("[data-cancel]").onclick = () => finish(new Error("취소했어요."));
      box.querySelectorAll("[data-sms]").forEach(b => b.onclick = () => {
        msg("문자 보내는 중…", true);
        ask({ smsSend: Number(b.getAttribute("data-sms")) }).then(x => {
          msg((x.smsSent || "") + " 번호로 인증번호 6자리를 보냈어요.", true);
          if (otpForm) { otpForm.style.display = ""; otpIn.focus(); startOtp(); }
        }).catch(e => msg((e && e.message) || "문자를 보내지 못했어요.", true));
      });
      if (otpForm) otpForm.addEventListener("submit", e => {
        e.preventDefault();
        stopOtp();
        const v = (otpIn.value || "").replace(/\D/g, "");
        if (v.length !== 6) return msg("숫자 6자리를 입력해 주세요.", true);
        msg("인증번호 확인 중…", true);
        ask({ smsCode: v }).catch(err => msg((err && err.message) || "인증번호가 맞지 않아요.", true));
      });
      tickTimer = setInterval(paintStatus, 1000);
      paintStatus();
      box.querySelector("[data-check]").focus();
      timer = setTimeout(() => poll(false), 2500);
    });
  }
  window.bennyAdminLogin = async function (app, pw) {
    const call = d => app.functions("asia-northeast3").httpsCallable("adminLogin")(d).then(r => (r && r.data) || {});
    const dev = devId();
    const name = devName();
    /* keyOk: 열쇠를 저장할 수 있음. 이번만 허용(onceOk)은 안 받음 — 이 페이지는 12시간 끝을 챙기지 않아서 */
    const r = await call({ password: pw, deviceId: dev, deviceKey: devKey(), deviceName: name, keyOk: 1 });
    saveId(r.deviceId); saveKey(r.deviceKey);
    if (r.token) return r.token;
    if (!r.pending) throw new Error("토큰을 받지 못했어요.");
    return waitUi(r, dev, name, call);
  };
  let enrolled = false;
  window.bennyAdminEnroll = function (app) {
    if (enrolled) return;
    enrolled = true;
    try {
      app.functions("asia-northeast3").httpsCallable("adminDevice")({ op: "enroll", deviceId: devId(), deviceKey: devKey(), deviceName: devName(), wantKey: 1 })
        .then(r => saveKey(r && r.data && r.data.deviceKey)).catch(() => { enrolled = false; });
    } catch (e) { enrolled = false; }
  };
})();

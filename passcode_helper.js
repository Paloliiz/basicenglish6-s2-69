/**
 * PARALLEL DIMENSION (M.6) — Passcode Helper & Mission Gatekeeper v1.2
 * ตัวช่วยอัตโนมัติสำหรับหน้าภารกิจ (M01–M16), บอสคำศัพท์ (V_U3–V_U6) และห้องสอบ (EXAM_U3–EXAM_U6)
 *
 * ความสามารถ:
 * 1. เปลี่ยนฟอนต์กล่องแสดงรหัสลับเป็น JetBrains Mono (เลข 0 มีขีดเฉียง แยกจาก D/O ชัดเจน)
 * 2. เพิ่มปุ่ม "📋 คัดลอกรหัสลับ (Copy)" ใต้รหัสอัตโนมัติ (ใช้ได้แม้หน้าสอบจะบล็อกการคลุมดำ)
 * 3. ใช้ MutationObserver ดักจับรหัสที่เพิ่งโผล่ขึ้นมาหลังสอบเสร็จหรือปราบบอสเสร็จแบบเรียลไทม์
 * 4. [ใหม่ v1.2] ตรวจสอบสถานะ OPEN / CLOSED จาก Google Sheets อัตโนมัติเมื่อเปิดหน้าเว็บ
 *    หากครูเปลี่ยนคอลัมน์ Status เป็น CLOSED ใน Google Sheets หน้านี้จะขึ้นจอล็อก "ปิดรับคะแนนแล้ว" ทันที
 *    ป้องกันนักเรียนเข้าลิงก์ตรง/บุ๊กมาร์กเก่ามาทำหลังหมดเขต (ครูใส่ ?teacher_preview=1 ต่อท้าย URL เพื่อข้ามได้)
 */
(function () {
    "use strict";

    var API_URL = "https://script.google.com/macros/s/AKfycbyCUcYJFaTdqjR17Mopw4tcqKJdR99eGVvqIsP4eIOcQeKItN6uqriJo_Un8YbAmUnn/exec";
    var PASSCODE_REGEX = /\b((?:U3[1-4]|U4[1-4]|U5[1-4]|U6[1-4]|V0[3-6]|EX[3-6]|FUT)-[A-Z0-9]{4,8})\b/;
    var isHelperCopying = false;

    // จับคู่ชื่อไฟล์หน้าเว็บ -> รหัสด่านใน Google Sheets (แท็บ Missions)
    var FILE_TO_MISSION = {
        "mission_3_1.html": "M01",
        "mission_3_2.html": "M02",
        "mission_3_3.html": "M03",
        "mission_3_4.html": "M04",
        "voice_lab.html": "V_U3",
        "unit3_exam.html": "EXAM_U3",
        "mission_4_1.html": "M05",
        "mission_4_2.html": "M06",
        "mission_4_3.html": "M07",
        "mission_4_4.html": "M08",
        "voice_lab_u4.html": "V_U4",
        "unit4_exam.html": "EXAM_U4",
        "mission_5_1.html": "M09",
        "mission_5_2.html": "M10",
        "mission_5_3.html": "M11",
        "mission_5_4.html": "M12",
        "voice_lab_u5.html": "V_U5",
        "unit5_exam.html": "EXAM_U5",
        "mission_6_1.html": "M13",
        "mission_6_2.html": "M14",
        "mission_6_3.html": "M15",
        "mission_6_4.html": "M16",
        "voice_lab_u6.html": "V_U6",
        "unit6_exam.html": "EXAM_U6"
    };

    // อนุญาต copy ชั่วคราวตอนปุ่มของ helper ทำงาน (เผื่อหน้าสอบมีตัวดัก event copy)
    document.addEventListener("copy", function (e) {
        if (isHelperCopying) {
            e.stopImmediatePropagation();
        }
    }, true);

    function detectMissionIdFromPath() {
        try {
            var path = (window.location.pathname || "").toLowerCase();
            var parts = path.split("/");
            var filename = parts[parts.length - 1] || "";
            if (FILE_TO_MISSION[filename]) return FILE_TO_MISSION[filename];
            // รองรับกรณีชื่อไฟล์มี _2 / _3 ต่อท้ายตอนทดสอบ
            var cleaned = filename.replace(/_\d+\.html$/, ".html");
            return FILE_TO_MISSION[cleaned] || null;
        } catch (e) {
            return null;
        }
    }

    function showClosedOverlay(missionId, title) {
        if (document.getElementById("pd-closed-gate-overlay")) return;

        var overlay = document.createElement("div");
        overlay.id = "pd-closed-gate-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.innerHTML = [
            '<div class="pd-closed-card">',
            '  <div class="pd-closed-icon">⛔</div>',
            '  <div class="pd-closed-badge">' + missionId + ' • CLOSED</div>',
            '  <h2 class="pd-closed-title">MISSION CLOSED</h2>',
            '  <p class="pd-closed-sub">หมดเขตทำภารกิจและส่งคะแนนรอบนี้แล้วครับ</p>',
            '  <div class="pd-closed-desc">',
            '    ด่าน <b>' + (title || missionId) + '</b> ถูกปิดระบบเพื่อตัดรอบเก็บคะแนนแล้ว<br>',
            '    หากนักเรียนมีเหตุจำเป็น (เช่น ป่วย/ลากิจ) ต้องการขอส่งซ่อม กรุณาติดต่อครูผู้สอนโดยตรงครับ',
            '  </div>',
            '  <button type="button" class="pd-closed-home-btn" onclick="window.location.href=\'index.html\'">🏠 กลับสู่หน้า Dashboard</button>',
            '</div>'
        ].join("\n");

        document.body.appendChild(overlay);
        document.body.style.overflow = "hidden";
    }

    function checkIfMissionClosed() {
        var params = new URLSearchParams(window.location.search || "");
        if (params.get("teacher_preview") === "1") return;

        var mId = detectMissionIdFromPath();
        if (!mId) return;

        fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: "checkMissionStatus",
                missionId: mId
            })
        })
        .then(function (r) { return r.json(); })
        .then(function (res) {
            if (res && res.status === "success" && res.missionStatus === "CLOSED") {
                showClosedOverlay(mId, res.title || mId);
            }
        })
        .catch(function () {
            // หากเครือข่ายขัดข้อง ไม่บล็อกหน้าเว็บ (ให้ระบบหลังบ้านดักตอนส่งรหัสแทน)
        });
    }

    function injectAssets() {
        if (!document.getElementById("pd-jetbrains-mono-font")) {
            var link = document.createElement("link");
            link.id = "pd-jetbrains-mono-font";
            link.rel = "stylesheet";
            link.href = "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@600;700;800&display=swap";
            document.head.appendChild(link);
        }

        if (!document.getElementById("pd-passcode-helper-style")) {
            var style = document.createElement("style");
            style.id = "pd-passcode-helper-style";
            style.textContent = [
                ".pd-code-readable {",
                "  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;",
                "  font-variant-numeric: slashed-zero !important;",
                "  letter-spacing: 0.1em !important;",
                "  user-select: text !important;",
                "  -webkit-user-select: text !important;",
                "  cursor: text !important;",
                "}",
                ".pd-copy-wrap {",
                "  margin-top: 12px;",
                "  margin-bottom: 4px;",
                "  display: flex;",
                "  flex-direction: column;",
                "  align-items: center;",
                "  gap: 6px;",
                "  user-select: none;",
                "  width: 100%;",
                "}",
                ".pd-copy-btn {",
                "  width: 100%;",
                "  max-width: 300px;",
                "  padding: 10px 16px;",
                "  margin-top: 0 !important;",
                "  border-radius: 12px;",
                "  border: 1px solid rgba(52, 211, 153, 0.75);",
                "  background: linear-gradient(90deg, #059669 0%, #10b981 100%);",
                "  color: #ffffff;",
                "  font-family: 'Prompt', 'Kanit', sans-serif;",
                "  font-size: 14px;",
                "  font-weight: 700;",
                "  cursor: pointer;",
                "  box-shadow: 0 4px 16px rgba(16, 185, 129, 0.35);",
                "  transition: transform 0.15s ease, filter 0.15s ease;",
                "}",
                ".pd-copy-btn:hover { filter: brightness(1.08); transform: translateY(-1px); }",
                ".pd-copy-btn:active { transform: translateY(0px); }",
                ".pd-copy-btn.pd-copied {",
                "  background: linear-gradient(90deg, #0284c7 0%, #0ea5e9 100%);",
                "  border-color: rgba(56, 189, 248, 0.85);",
                "  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);",
                "}",
                ".pd-code-note {",
                "  font-family: 'Prompt', 'Kanit', sans-serif;",
                "  font-size: 11px;",
                "  font-weight: 400;",
                "  color: #cbd5e1;",
                "  line-height: 1.4;",
                "  text-align: center;",
                "}",
                ".pd-code-note .pd-zero {",
                "  font-family: 'JetBrains Mono', monospace;",
                "  font-variant-numeric: slashed-zero;",
                "  color: #fcd34d;",
                "  font-weight: 700;",
                "}",
                "#pd-helper-toast {",
                "  position: fixed;",
                "  top: 20px;",
                "  right: 20px;",
                "  z-index: 99999;",
                "  padding: 12px 18px;",
                "  border-radius: 14px;",
                "  background: rgba(13, 9, 29, 0.96);",
                "  border: 1px solid rgba(52, 211, 153, 0.7);",
                "  border-left: 4px solid #34d399;",
                "  color: #ecfdf5;",
                "  font-family: 'Prompt', 'Kanit', sans-serif;",
                "  font-size: 13px;",
                "  font-weight: 600;",
                "  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55);",
                "  opacity: 0;",
                "  transform: translateY(-8px);",
                "  transition: opacity 0.25s ease, transform 0.25s ease;",
                "  pointer-events: none;",
                "}",
                "#pd-closed-gate-overlay {",
                "  position: fixed;",
                "  inset: 0;",
                "  z-index: 999999;",
                "  background: rgba(7, 5, 16, 0.96);",
                "  backdrop-filter: blur(12px);",
                "  display: flex;",
                "  align-items: center;",
                "  justify-content: center;",
                "  padding: 20px;",
                "}",
                ".pd-closed-card {",
                "  max-width: 460px;",
                "  width: 100%;",
                "  background: linear-gradient(145deg, rgba(21, 15, 46, 0.96), rgba(13, 9, 29, 0.98));",
                "  border: 1.5px solid rgba(244, 63, 94, 0.55);",
                "  border-radius: 24px;",
                "  padding: 32px 24px;",
                "  text-align: center;",
                "  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.75), 0 0 30px rgba(244, 63, 94, 0.18);",
                "  font-family: 'Prompt', 'Kanit', sans-serif;",
                "  color: #f1f5f9;",
                "}",
                ".pd-closed-icon { font-size: 54px; line-height: 1; margin-bottom: 12px; }",
                ".pd-closed-badge {",
                "  display: inline-block;",
                "  padding: 4px 12px;",
                "  border-radius: 999px;",
                "  background: rgba(136, 19, 55, 0.75);",
                "  border: 1px solid rgba(251, 113, 133, 0.5);",
                "  color: #fecdd3;",
                "  font-family: 'JetBrains Mono', monospace;",
                "  font-size: 11px;",
                "  font-weight: 700;",
                "  margin-bottom: 10px;",
                "}",
                ".pd-closed-title {",
                "  font-family: 'Orbitron', 'Prompt', sans-serif;",
                "  font-size: 26px;",
                "  font-weight: 900;",
                "  color: #fb7185;",
                "  margin: 0 0 6px 0;",
                "}",
                ".pd-closed-sub { font-size: 15px; font-weight: 600; color: #ffffff; margin: 0 0 16px 0; }",
                ".pd-closed-desc {",
                "  background: rgba(2, 6, 23, 0.7);",
                "  border: 1px solid rgba(244, 63, 94, 0.25);",
                "  border-radius: 14px;",
                "  padding: 14px;",
                "  font-size: 13px;",
                "  line-height: 1.6;",
                "  color: #cbd5e1;",
                "  margin-bottom: 20px;",
                "}",
                ".pd-closed-home-btn {",
                "  width: 100%;",
                "  padding: 13px 18px;",
                "  border-radius: 12px;",
                "  border: 1px solid #475569;",
                "  background: #1e293b;",
                "  color: #ffffff;",
                "  font-family: 'Prompt', 'Kanit', sans-serif;",
                "  font-size: 14px;",
                "  font-weight: 700;",
                "  cursor: pointer;",
                "  transition: background 0.2s ease;",
                "}",
                ".pd-closed-home-btn:hover { background: #334155; }"
            ].join("\n");
            document.head.appendChild(style);
        }
    }

    function showToast(message) {
        var toast = document.getElementById("pd-helper-toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "pd-helper-toast";
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.style.opacity = "1";
        toast.style.transform = "translateY(0)";

        clearTimeout(toast._pdTimer);
        toast._pdTimer = setTimeout(function () {
            toast.style.opacity = "0";
            toast.style.transform = "translateY(-8px)";
        }, 2800);
    }

    function copyPasscodeToClipboard(code, btnEl) {
        function onSuccess() {
            if (btnEl) {
                var originalText = btnEl.getAttribute("data-orig-text") || "📋 คัดลอกรหัสลับ (Copy)";
                btnEl.textContent = "✅ คัดลอก " + code + " แล้ว! นำไปวางหน้าหลักได้เลย";
                btnEl.classList.add("pd-copied");
                clearTimeout(btnEl._resetTimer);
                btnEl._resetTimer = setTimeout(function () {
                    btnEl.textContent = originalText;
                    btnEl.classList.remove("pd-copied");
                }, 2500);
            }
            showToast("✅ คัดลอกรหัส " + code + " เรียบร้อยแล้ว!");
        }

        function fallbackCopy() {
            try {
                isHelperCopying = true;
                var ta = document.createElement("textarea");
                ta.value = code;
                ta.setAttribute("readonly", "");
                ta.style.position = "fixed";
                ta.style.top = "-9999px";
                ta.style.left = "-9999px";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                ta.setSelectionRange(0, code.length);
                var ok = document.execCommand("copy");
                document.body.removeChild(ta);
                isHelperCopying = false;
                if (ok) {
                    onSuccess();
                } else {
                    window.prompt("คัดลอกรหัสลับด้านล่างเพื่อนำไปวางในหน้า Dashboard:", code);
                }
            } catch (err) {
                isHelperCopying = false;
                window.prompt("คัดลอกรหัสลับด้านล่างเพื่อนำไปวางในหน้า Dashboard:", code);
            }
        }

        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            navigator.clipboard.writeText(code).then(onSuccess).catch(fallbackCopy);
        } else {
            fallbackCopy();
        }
    }

    function containerAlreadyHasCopyButton(el) {
        var parent = el.parentElement;
        if (!parent) return false;
        if (parent.querySelector(".pd-copy-wrap")) return true;
        var buttons = parent.querySelectorAll("button");
        for (var i = 0; i < buttons.length; i++) {
            var txt = (buttons[i].textContent || "").toLowerCase();
            if (txt.indexOf("คัดลอก") !== -1 || txt.indexOf("copy") !== -1) {
                return true;
            }
        }
        return false;
    }

    function isPasscodeElement(el) {
        if (!el || el.nodeType !== 1) return false;
        var tag = el.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "OPTION") {
            return false;
        }
        if (el.closest(".pd-copy-wrap") || el.closest("#pd-closed-gate-overlay") || el.id === "pd-helper-toast") return false;

        var text = (el.textContent || "").trim();
        if (!text || text.length > 26) return false;

        var match = text.match(PASSCODE_REGEX);
        if (!match) return false;

        if (/X{3,}/.test(match[1])) return false;

        for (var i = 0; i < el.children.length; i++) {
            var childText = (el.children[i].textContent || "").trim();
            if (PASSCODE_REGEX.test(childText)) {
                return false;
            }
        }
        return match[1];
    }

    function enhanceElement(el) {
        var code = isPasscodeElement(el);
        if (!code) return;

        el.classList.add("pd-code-readable");

        var existingBtn = el.parentElement && el.parentElement.querySelector(".pd-copy-btn[data-pd-target-code]");
        if (existingBtn) {
            existingBtn.setAttribute("data-pd-target-code", code);
            return;
        }

        if (containerAlreadyHasCopyButton(el)) {
            return;
        }

        var wrap = document.createElement("div");
        wrap.className = "pd-copy-wrap";

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "pd-copy-btn";
        btn.setAttribute("data-orig-text", "📋 คัดลอกรหัสลับ (Copy)");
        btn.setAttribute("data-pd-target-code", code);
        btn.textContent = "📋 คัดลอกรหัสลับ (Copy)";
        btn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            var latestCode = btn.getAttribute("data-pd-target-code") || code;
            copyPasscodeToClipboard(latestCode, btn);
        });

        var note = document.createElement("div");
        note.className = "pd-code-note";
        note.innerHTML = 'เลขศูนย์ (<span class="pd-zero">0</span>) มีขีดเฉียง แตกต่างจากตัว <span class="pd-zero">D</span> ชัดเจน';

        wrap.appendChild(btn);
        wrap.appendChild(note);

        if (el.nextSibling) {
            el.parentNode.insertBefore(wrap, el.nextSibling);
        } else {
            el.parentNode.appendChild(wrap);
        }
    }

    function scanDOM(root) {
        if (!root || !root.querySelectorAll) return;
        if (root.nodeType === 1) enhanceElement(root);
        var nodes = root.querySelectorAll("p, div, span, h1, h2, h3, h4, strong, b, code");
        for (var i = 0; i < nodes.length; i++) {
            enhanceElement(nodes[i]);
        }
    }

    function init() {
        injectAssets();
        checkIfMissionClosed();
        scanDOM(document.body);

        if (typeof MutationObserver !== "undefined" && document.body) {
            var scanScheduled = false;
            var observer = new MutationObserver(function () {
                if (scanScheduled) return;
                scanScheduled = true;
                setTimeout(function () {
                    scanScheduled = false;
                    scanDOM(document.body);
                }, 120);
            });
            observer.observe(document.body, {
                childList: true,
                subtree: true,
                characterData: true
            });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();

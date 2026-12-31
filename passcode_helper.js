/**
 * PARALLEL DIMENSION (M.6) — Passcode Helper v1.1
 * ตัวช่วยอัตโนมัติสำหรับหน้าภารกิจ (M01–M16), บอสคำศัพท์ (V_U3–V_U6) และห้องสอบ (EXAM_U3–EXAM_U6)
 *
 * ความสามารถ:
 * 1. เปลี่ยนฟอนต์กล่องแสดงรหัสลับเป็น JetBrains Mono (เลข 0 มีขีดเฉียง แยกจาก D/O ชัดเจน)
 * 2. เพิ่มปุ่ม "📋 คัดลอกรหัสลับ (Copy)" ใต้รหัสอัตโนมัติ (ใช้ได้แม้หน้าสอบจะบล็อกการคลุมดำ)
 * 3. ใช้ MutationObserver ดักจับรหัสที่เพิ่งโผล่ขึ้นมาหลังสอบเสร็จหรือปราบบอสเสร็จแบบเรียลไทม์
 * 4. ป้องกันการสร้างปุ่มซ้ำบนหน้าที่มีปุ่มคัดลอกในตัวอยู่แล้ว
 */
(function () {
    "use strict";

    var PASSCODE_REGEX = /\b((?:U3[1-4]|U4[1-4]|U5[1-4]|U6[1-4]|V0[3-6]|EX[3-6]|FUT)-[A-Z0-9]{4,8})\b/;
    var isHelperCopying = false;

    // อนุญาต copy ชั่วคราวตอนปุ่มของ helper ทำงาน (เผื่อหน้าสอบมีตัวดัก event copy)
    document.addEventListener("copy", function (e) {
        if (isHelperCopying) {
            e.stopImmediatePropagation();
        }
    }, true);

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
                "}"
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
        if (el.closest(".pd-copy-wrap") || el.id === "pd-helper-toast") return false;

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

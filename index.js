const MODULE_NAME = 'black_cat_companion';

const defaultState = Object.freeze({
    visible: true,
    hunger: 72,
    mood: 70,
    energy: 76,
    affection: 18,
    sleeping: false,
    name: '小黑',
    lastTick: Date.now(),
});

let initialized = false;
let catButton = null;
let panel = null;
let bubble = null;

function getContextSafe() {
    try {
        return window.SillyTavern?.getContext?.() ?? null;
    } catch {
        return null;
    }
}

function getSettings() {
    const context = getContextSafe();
    if (!context?.extensionSettings) {
        return structuredClone(defaultState);
    }

    if (!context.extensionSettings[MODULE_NAME]) {
        context.extensionSettings[MODULE_NAME] = structuredClone(defaultState);
    }

    const settings = context.extensionSettings[MODULE_NAME];
    for (const [key, value] of Object.entries(defaultState)) {
        if (!Object.hasOwn(settings, key)) {
            settings[key] = value;
        }
    }

    return settings;
}

function saveSettings() {
    const context = getContextSafe();
    try {
        context?.saveSettingsDebounced?.();
    } catch {
        // ignore
    }
}

function clamp(value, min = 0, max = 100) {
    const num = Number(value) || 0;
    return Math.max(min, Math.min(max, num));
}

function randomItem(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function queryInput() {
    const selectors = [
        '#send_textarea',
        'textarea#send_textarea',
        'textarea[name="send_textarea"]',
        'textarea[placeholder*="输入"]',
        'textarea[placeholder*="说"]',
        'textarea',
        '[contenteditable="true"][role="textbox"]',
        '[contenteditable="true"]',
    ];

    for (const selector of selectors) {
        const nodes = Array.from(document.querySelectorAll(selector));
        const target = nodes.find((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 20 && rect.height > 10;
        });

        if (target) return target;
    }

    return null;
}

function insertIntoInput(text) {
    const el = queryInput();
    if (!el) {
        try {
            navigator.clipboard?.writeText(text);
        } catch {
            // ignore
        }
        toast('没找到输入框，内容已尽量复制到剪贴板。');
        return;
    }

    if (el.isContentEditable) {
        el.innerText = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
        el.focus();
        return;
    }

    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
    if (setter) setter.call(el, text);
    else el.value = text;

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.focus();
}

function toast(message) {
    const safe = String(message ?? '').trim();
    if (!safe) return;

    if (window.toastr?.info) {
        window.toastr.info(safe);
        return;
    }

    console.log(`[${MODULE_NAME}] ${safe}`);
}

function moodText(settings) {
    if (settings.sleeping) return '小黑猫蜷成一团睡着了。';
    if (settings.hunger < 25) return '它饿了，正可怜巴巴地看着你。';
    if (settings.energy < 25) return '它有点困，尾巴慢吞吞地晃着。';
    if (settings.mood > 80) return '它心情很好，像一团柔软的小影子。';
    if (settings.affection > 70) return '它很黏你，已经把你当成自己人。';
    if (settings.mood < 30) return '它有点闷闷不乐，缩在角落里。';
    return '它安静地趴着，偶尔抬眼看你。';
}

function statMarkup(label, value) {
    const v = clamp(value);
    return `
        <div class="bcc-stat">
            <div class="bcc-stat-row">
                <span>${label}</span>
                <span>${Math.round(v)}/100</span>
            </div>
            <div class="bcc-bar"><div style="width:${v}%"></div></div>
        </div>
    `;
}

function tick(settings) {
    const now = Date.now();
    const diffMin = Math.max(0, (now - (settings.lastTick || now)) / 60000);
    if (diffMin < 0.4) return;

    if (settings.sleeping) {
        settings.energy = clamp(settings.energy + diffMin * 3.0);
        settings.hunger = clamp(settings.hunger - diffMin * 1.2);
        settings.mood = clamp(settings.mood + diffMin * 0.3);
    } else {
        settings.hunger = clamp(settings.hunger - diffMin * 1.5);
        settings.energy = clamp(settings.energy - diffMin * 0.8);
        settings.mood = clamp(settings.mood - (settings.hunger < 25 ? diffMin * 1.4 : diffMin * 0.25));
    }

    settings.lastTick = now;
    saveSettings();
}

function renderBubble(text) {
    if (!bubble) return;
    bubble.textContent = text;
    bubble.classList.add('bcc-show');
    clearTimeout(renderBubble._timer);
    renderBubble._timer = setTimeout(() => {
        bubble?.classList.remove('bcc-show');
    }, 3600);
}

function getCharacterName() {
    const context = getContextSafe();
    try {
        if (context?.name2) return context.name2;
        if (typeof context?.characterId === 'number' && context.characters?.[context.characterId]?.name) {
            return context.characters[context.characterId].name;
        }
    } catch {}
    return '当前角色';
}

function updatePanel() {
    if (!panel) return;
    const settings = getSettings();
    tick(settings);

    panel.innerHTML = `
        <div class="bcc-title-row">
            <div>
                <div class="bcc-title">🐈‍⬛ ${escapeHtml(settings.name)}</div>
                <div class="bcc-sub">${escapeHtml(moodText(settings))}</div>
            </div>
            <button class="bcc-close" data-bcc-close>×</button>
        </div>

        ${statMarkup('饱腹', settings.hunger)}
        ${statMarkup('心情', settings.mood)}
        ${statMarkup('精力', settings.energy)}
        ${statMarkup('亲密', settings.affection)}

        <div class="bcc-actions">
            <button class="bcc-btn bcc-primary" data-bcc-action="feed">🍗 喂食</button>
            <button class="bcc-btn" data-bcc-action="pet">🤍 摸摸</button>
            <button class="bcc-btn" data-bcc-action="play">🧶 逗猫</button>
            <button class="bcc-btn" data-bcc-action="sleep">🌙 睡觉</button>
            <button class="bcc-btn" data-bcc-action="status">📋 状态</button>
            <button class="bcc-btn" data-bcc-action="rename">✏️ 改名</button>
            <button class="bcc-btn bcc-full" data-bcc-action="prompt">💬 让它入戏</button>
        </div>
    `;

    panel.querySelector('[data-bcc-close]')?.addEventListener('click', () => {
        panel?.classList.remove('bcc-show');
    });

    panel.querySelectorAll('[data-bcc-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
            handleAction(btn.getAttribute('data-bcc-action'));
        });
    });
}

function escapeHtml(text) {
    return String(text ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
}

function handleAction(action) {
    const settings = getSettings();
    tick(settings);

    if (action === 'feed') {
        settings.sleeping = false;
        settings.hunger = clamp(settings.hunger + 22);
        settings.mood = clamp(settings.mood + 8);
        settings.energy = clamp(settings.energy + 3);
        settings.affection = clamp(settings.affection + 3);
        renderBubble(randomItem([
            '喵呜。它把小鱼干叼走了。',
            '它吃完舔了舔爪子，好像心情不错。',
            '小黑猫低头吃了两口，又抬眼看你。',
        ]));
    }

    if (action === 'pet') {
        if (settings.sleeping) {
            settings.affection = clamp(settings.affection + 1);
            renderBubble('它睡得很熟，只轻轻动了一下耳朵。');
        } else {
            settings.mood = clamp(settings.mood + 12);
            settings.affection = clamp(settings.affection + 6);
            settings.energy = clamp(settings.energy - 2);
            renderBubble(randomItem([
                '它眯起眼睛，喉咙里发出很轻的呼噜声。',
                '它没有躲开，还把脑袋往你手心蹭了一下。',
                '尾巴轻轻拍了拍桌面。',
            ]));
        }
    }

    if (action === 'play') {
        settings.sleeping = false;
        if (settings.energy < 12) {
            settings.mood = clamp(settings.mood - 2);
            renderBubble('它太困了，只敷衍地碰了一下毛线球。');
        } else {
            settings.energy = clamp(settings.energy - 16);
            settings.mood = clamp(settings.mood + 14);
            settings.affection = clamp(settings.affection + 5);
            renderBubble(randomItem([
                '它跃起来扑向毛线球，像一团会动的小影子。',
                '它玩得很开心，眼睛亮得像两颗小绿宝石。',
                '它追着你的手指跑了一圈，又突然假装什么都没发生。',
            ]));
        }
    }

    if (action === 'sleep') {
        settings.sleeping = !settings.sleeping;
        if (settings.sleeping) {
            settings.energy = clamp(settings.energy + 8);
            settings.mood = clamp(settings.mood + 2);
            renderBubble('小黑猫蜷成一团，尾巴盖住鼻尖，睡着了。');
        } else {
            renderBubble('小黑猫醒了，懒洋洋地伸了个腰。');
        }
    }

    if (action === 'status') {
        renderBubble(
            `${settings.name}的状态：\n` +
            `饱腹 ${Math.round(settings.hunger)}/100\n` +
            `心情 ${Math.round(settings.mood)}/100\n` +
            `精力 ${Math.round(settings.energy)}/100\n` +
            `亲密 ${Math.round(settings.affection)}/100`
        );
    }

    if (action === 'rename') {
        const nextName = prompt('给小黑猫改个名字：', settings.name || '小黑');
        if (nextName) {
            settings.name = nextName.trim().slice(0, 12) || '小黑';
            renderBubble(`喵。以后它就叫「${settings.name}」了。`);
        }
    }

    if (action === 'prompt') {
        const promptText =
            `【桌宠小黑猫互动】\n` +
            `${settings.name}现在趴在酒馆角落。\n` +
            `它的状态：饱腹${Math.round(settings.hunger)}/100，心情${Math.round(settings.mood)}/100，精力${Math.round(settings.energy)}/100，亲密${Math.round(settings.affection)}/100。\n` +
            `请让它以一只灵动、聪明、略微神秘的小黑猫身份参与当前剧情。它可以蹭我、叼来线索、警觉地盯着某人、打翻酒杯，或对当前角色表现出喜欢/戒备，但不要替我做决定。`;
        insertIntoInput(promptText);
        renderBubble('我已经准备好入戏啦。');
    }

    saveSettings();
    renderButton();
    updatePanel();
}

function renderButton() {
    if (!catButton) return;
    const settings = getSettings();
    tick(settings);

    catButton.classList.toggle('bcc-hidden', !settings.visible);
    catButton.classList.toggle('bcc-sleeping', !!settings.sleeping);
    catButton.classList.toggle('bcc-hungry', settings.hunger < 30);
    catButton.classList.toggle('bcc-happy', settings.mood > 72 && !settings.sleeping);
    catButton.setAttribute('title', `${settings.name}｜${moodText(settings)}`);
}

function createUi() {
    if (catButton) return;

    catButton = document.createElement('button');
    catButton.id = 'bcc-cat-button';
    catButton.className = 'bcc-cat-button';
    catButton.type = 'button';
    catButton.innerHTML = `
        <span class="bcc-cat-face">🐈‍⬛</span>
        <span class="bcc-cat-sparkle">✦</span>
    `;
    catButton.addEventListener('click', () => {
        updatePanel();
        panel?.classList.toggle('bcc-show');
    });

    panel = document.createElement('div');
    panel.id = 'bcc-panel';
    panel.className = 'bcc-panel';

    bubble = document.createElement('div');
    bubble.id = 'bcc-bubble';
    bubble.className = 'bcc-bubble';

    document.body.appendChild(catButton);
    document.body.appendChild(panel);
    document.body.appendChild(bubble);

    renderButton();
    updatePanel();

    setTimeout(() => {
        renderBubble('喵。小黑猫已经趴到你的酒馆角落里了。');
    }, 700);
}

function setupChatListener() {
    const context = getContextSafe();
    const eventSource = context?.eventSource;
    const eventTypes = context?.event_types;
    if (!eventSource || !eventTypes?.CHAT_CHANGED) return;

    eventSource.on(eventTypes.CHAT_CHANGED, () => {
        updatePanel();
        renderButton();
    });
}

function setupReadyInit() {
    const context = getContextSafe();
    const eventSource = context?.eventSource;
    const eventTypes = context?.event_types;

    if (eventSource && eventTypes?.APP_READY) {
        eventSource.on(eventTypes.APP_READY, async () => {
            setTimeout(init, 150);
        });
        return;
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
}

function init() {
    if (initialized) return;
    initialized = true;
    createUi();
    setupChatListener();
    startIdleTimer();
}

function startIdleTimer() {
    if (window.__bccIdleTimer) return;
    window.__bccIdleTimer = setInterval(() => {
        const settings = getSettings();
        tick(settings);
        renderButton();
        updatePanel();

        if (!settings.visible) return;
        if (Math.random() > 0.35) return;

        if (settings.sleeping) {
            renderBubble(randomItem(['Zzz……', '小黑猫在睡梦里轻轻甩了一下尾巴。']));
        } else if (settings.hunger < 25) {
            renderBubble(randomItem(['喵……它饿了。', '小黑猫把空盘子往你这边推了推。']));
        } else if (settings.energy < 25) {
            renderBubble(randomItem(['它打了个哈欠。', '小黑猫趴下来，把尾巴盖在爪子上。']));
        } else {
            renderBubble(randomItem([
                '小黑猫安静地看着酒馆里的灯。',
                '它忽然抬头，好像听见了什么。',
                '它绕着酒杯走了一圈。',
            ]));
        }
    }, 75000);
}

export function onActivate() {
    setupReadyInit();
}

setupReadyInit();

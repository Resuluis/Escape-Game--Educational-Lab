// ============================================================================
// 🎮 ANA OYUN DÖNGÜSÜ (game.js)
// Geniş cehennem manzarası, Ses/Müzik motoru, Cerberus & Melek Boss barı.
// ============================================================================

import * as THREE from 'three';
import { HELL_FLOORS, SWORDS, PASSIVE_UPGRADES, RARITIES } from './config.js';
import { HellArena } from './arena.js';
import { FirstPersonPlayer } from './player.js';
import { SwordController } from './weapons.js';
import { EnemyManager } from './enemies.js';
import { SoundEngine } from './sound.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a0b08);
// Çevreyi çok daha geniş ve görkemli görebilmek için sisi açtık (0.011)!
scene.fog = new THREE.FogExp2(0x1a0b08, 0.011);

const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.1, 600);
scene.add(camera);

const ambientLight = new THREE.AmbientLight(0xff8a65, 0.55);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0xffb74d, 1.15);
dirLight.position.set(25, 50, 25);
dirLight.castShadow = true;
scene.add(dirLight);

const sound = new SoundEngine();
const arena = new HellArena(scene);
const player = new FirstPersonPlayer(camera);
const swordController = new SwordController(camera, scene);
const enemyManager = new EnemyManager(scene);

// Dash yapıldığında rüzgar fırlama sesi çalsın
player.onDash = () => sound.playDash();

let currentFloorIndex = 0;
let gameState = 'menu';
let runKills = 0;
let gameTime = 0;
let screenShake = 0;
let floorClearedHandled = false;
let traderStock = [];
let bossWarningTimer = 0;
let pendingChestUpgrade = null;

const clock = new THREE.Clock();

const ui = {
    hud: document.getElementById('hud'),
    startScreen: document.getElementById('start-screen'),
    pauseScreen: document.getElementById('pause-screen'),
    upgradeScreen: document.getElementById('upgrade-screen'),
    upgradeCards: document.getElementById('upgrade-cards'),
    chestScreen: document.getElementById('chest-screen'),
    chestCardHolder: document.getElementById('chest-card-holder'),
    traderScreen: document.getElementById('trader-screen'),
    traderGold: document.getElementById('trader-gold'),
    traderCards: document.getElementById('trader-cards'),
    gameoverScreen: document.getElementById('gameover-screen'),
    gameoverInfo: document.getElementById('gameover-info'),
    victoryScreen: document.getElementById('victory-screen'),
    floorTitle: document.getElementById('floor-title'),
    floorSubtitle: document.getElementById('floor-subtitle'),
    enemyCounter: document.getElementById('enemy-counter'),
    swordLabel: document.getElementById('sword-label'),
    goldLabel: document.getElementById('gold-label'),
    healthText: document.getElementById('health-text'),
    healthFill: document.getElementById('health-fill'),
    dashStatus: document.getElementById('dash-status'),
    skillStatus: document.getElementById('skill-status'),
    portalHint: document.getElementById('portal-hint'),
    routeArrow: document.getElementById('route-arrow'),
    traderHint: document.getElementById('trader-hint'),
    damageFlash: document.getElementById('damage-flash'),
    bestFloorText: document.getElementById('best-floor-text'),
    totalKillsText: document.getElementById('total-kills-text'),
    bossHud: document.getElementById('boss-hud'),
    bossName: document.getElementById('boss-name'),
    bossFill: document.getElementById('boss-fill'),
    bossWarning: document.getElementById('boss-warning'),
};

function loadBestStats() {
    const bestFloor = Number(localStorage.getItem('hd_bestFloor') || 0);
    const totalKills = Number(localStorage.getItem('hd_totalKills') || 0);
    ui.bestFloorText.textContent = `${bestFloor} / ${HELL_FLOORS.length}`;
    ui.totalKillsText.textContent = totalKills;
}

function saveProgress(floorNumber, killsAdded) {
    const prevFloor = Number(localStorage.getItem('hd_bestFloor') || 0);
    if (floorNumber > prevFloor) localStorage.setItem('hd_bestFloor', floorNumber);
    const prevKills = Number(localStorage.getItem('hd_totalKills') || 0);
    localStorage.setItem('hd_totalKills', prevKills + killsAdded);
    loadBestStats();
}

window.closeModal = function(id) {
    document.getElementById(id).style.display = 'none';
};

function populateArmoryModal() {
    const grid = document.getElementById('armory-grid');
    grid.innerHTML = Object.values(SWORDS).map(sw => {
        const r = RARITIES[sw.rarity];
        return `
            <div class="info-card" style="border-color:${r.color};">
                <span class="rarity-badge" style="background:${r.bg}; color:${r.color};">${r.label}</span>
                <h3 style="color:${r.color};">${sw.emoji} ${sw.name}</h3>
                <p>Hasar: <b>${sw.damage}</b> | Menzil: <b>${sw.range}</b>${sw.lifesteal ? ` | Can Çalma: <b>+${sw.lifesteal}</b>` : ''}</p>
                <p style="margin-top:6px; color:#ffe082;">✨ <b>${sw.skillName}:</b> ${sw.skillDesc}</p>
            </div>
        `;
    }).join('');
}

const ENEMY_GUIDE = [
    { icon: '👿', name: 'Küçük İblis', tag: 'Hızlı', desc: 'Zıplayarak üzerine atılır. Canı azdır ama sürü halinde tehlikelidir.' },
    { icon: '💀', name: 'İskelet Savaşçı & Okçu', tag: 'Yakın / Menzilli', desc: 'İskeletler kılıçla yaklaşırken Okçular uzaktan zehirli yeşil oklar atar.' },
    { icon: '🦎', name: 'Cehennem Kertenkelesi & Kurt', tag: 'Çok Hızlı', desc: 'Alçak ve çok hızlı sürüngenlerdir. Sürü halinde etrafını sararlar.' },
    { icon: '🛡️', name: 'Kalkanlı Şövalye', tag: 'Zırhlı', desc: 'Önden vuruşların %75’ini demir kalkanıyla engeller! Arkadan vur veya Sağ Tık/Q ile kalkanını kır.' },
    { icon: '🔮', name: 'Ateş Büyücüsü', tag: 'Menzilli', desc: 'Ateş topu fırlatır. Ateş topuna kılıç savurarak geri yansıtabilirsin!' },
    { icon: '💣', name: 'Patlayıcı İblis', tag: 'Tehlikeli', desc: 'Yanıp sönerek koşar ve yaklaşınca patlar. Patlamadan kes ya da Dash ile kaç.' },
    { icon: '🐕', name: 'Cerberus (3 Başlı Tazı)', tag: '5. Kat Boss', desc: 'Yerde kırmızı şerit çıkarıp roket gibi atılır! Kırmızı şeridi görünce yana Dash at!' },
    { icon: '🐉', name: 'Cehennem Ejderhası (Boss)', tag: '%10 Şanslı Boss', desc: 'İlk 5 kat ve önceki ejderha katlarında düşük olasılıkla çıkar. 5’li ateş nefesi ve hücum atar; kesince ödüllü boss sandığı düşürür.' },
    { icon: '👼', name: 'Düşmüş Başmelek Serafim', tag: '9. Kat Final Boss', desc: '2 fazlıdır! %50 canın altında öfkelenir, kızıl ışık yaylımı ve şok halkası atar!' },
];

function populateBestiaryModal() {
    const grid = document.getElementById('bestiary-grid');
    grid.innerHTML = ENEMY_GUIDE.map(e => `
        <div class="info-card">
            <span class="rarity-badge" style="background:rgba(255,87,34,0.2); color:#ffab91;">${e.tag}</span>
            <h3 style="color:#ffd54f;">${e.icon} ${e.name}</h3>
            <p>${e.desc}</p>
        </div>
    `).join('');
}

document.getElementById('btn-open-armory').onclick = () => {
    populateArmoryModal();
    document.getElementById('armory-modal').style.display = 'flex';
};
document.getElementById('btn-open-bestiary').onclick = () => {
    populateBestiaryModal();
    document.getElementById('bestiary-modal').style.display = 'flex';
};
document.getElementById('btn-open-settings').onclick = () => {
    document.getElementById('settings-modal').style.display = 'flex';
};
document.getElementById('btn-pause-settings').onclick = () => {
    document.getElementById('settings-modal').style.display = 'flex';
};

// Fare Hassasiyeti ve Ses Ayarları
const sensSlider = document.getElementById('sens-slider');
const sensValue = document.getElementById('sens-value');
sensSlider.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    sensValue.textContent = val.toFixed(1);
    player.mouseSensitivity = val * 0.001;
});

const volSlider = document.getElementById('vol-slider');
const volValue = document.getElementById('vol-value');
volSlider.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    volValue.textContent = `%${Math.round(val * 100)}`;
    sound.setVolume(val);
});

function updateSwordLabel() {
    const sw = swordController.currentSword;
    const rarity = RARITIES[sw.rarity];
    ui.swordLabel.innerHTML = `${sw.emoji} ${sw.name} <span style="color:${rarity.color}">[${rarity.label}]</span>`;
}

// Yüksek katlarda bile Efsanevi ve Epik kılıçlar nadir kalır.
function pickSwordByFloorRarity(floorIndex) {
    const all = Object.values(SWORDS).filter(s => s.id !== swordController.currentSword.id);
    const roll = Math.random();

    let targetRarity = 'rare';
    if (floorIndex >= 4) {
        targetRarity = roll < 0.10 ? 'legendary' : (roll < 0.40 ? 'epic' : 'rare');
    } else if (floorIndex === 3) {
        targetRarity = roll < 0.06 ? 'legendary' : (roll < 0.24 ? 'epic' : 'rare');
    } else if (floorIndex === 2) {
        targetRarity = roll < 0.03 ? 'legendary' : (roll < 0.15 ? 'epic' : 'rare');
    } else if (floorIndex === 1) {
        targetRarity = roll < 0.01 ? 'legendary' : (roll < 0.08 ? 'epic' : 'rare');
    } else {
        targetRarity = roll < 0.04 ? 'epic' : 'rare';
    }

    const pool = all.filter(s => s.rarity === targetRarity);
    if (pool.length > 0) return pool[Math.floor(Math.random() * pool.length)];
    return all[Math.floor(Math.random() * all.length)];
}

// Güçlendirmelerde yüksek enderlik olasılıkları ilerleyen katlarda da sınırlı tutulur.
function pickUpgradesByFloorRarity(floorIndex, count = 2) {
    const chosen = [];
    const available = [...PASSIVE_UPGRADES];

    for (let i = 0; i < count && available.length > 0; i++) {
        const roll = Math.random();
        let targetRarity = 'common';
        if (floorIndex >= 4) {
            targetRarity = roll < 0.08 ? 'legendary' : (roll < 0.30 ? 'epic' : (roll < 0.60 ? 'rare' : 'common'));
        } else if (floorIndex === 3) {
            targetRarity = roll < 0.04 ? 'legendary' : (roll < 0.17 ? 'epic' : (roll < 0.48 ? 'rare' : 'common'));
        } else if (floorIndex >= 2) {
            targetRarity = roll < 0.02 ? 'legendary' : (roll < 0.10 ? 'epic' : (roll < 0.38 ? 'rare' : 'common'));
        } else if (floorIndex === 1) {
            targetRarity = roll < 0.01 ? 'legendary' : (roll < 0.08 ? 'epic' : (roll < 0.30 ? 'rare' : 'common'));
        } else {
            targetRarity = roll < 0.04 ? 'epic' : (roll < 0.20 ? 'rare' : 'common');
        }

        let pool = available.filter(u => u.rarity === targetRarity);
        if (pool.length === 0) pool = available;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        chosen.push(pick);
        available.splice(available.indexOf(pick), 1);
    }
    return chosen;
}

function loadFloor(index) {
    currentFloorIndex = index;
    floorClearedHandled = false;
    traderStock = [];
    bossWarningTimer = 0;
    ui.bossWarning.style.display = 'none';

    const baseFloor = HELL_FLOORS[index];
    const floorConfig = { ...baseFloor };

    // Ejderha: ilk 5 katta ve daha sonraki ejderha katlarında bağımsız olarak %10 olasılıkla gelir.
    // Gelmezse eski boss katlarında Cerberus veya Karanlık Melek Muhafızından biri çıkar.
    if (index <= 7 && Math.random() < 0.10) {
        floorConfig.miniBoss = 'dragon_boss';
        floorConfig.name = `${index + 1}. Kat: EJDERHA İNİ (BOSS)`;
        floorConfig.subtitle = '🐉 Cehennem Ejderhası uyandı! Yüzde 10 ihtimalin gerçekleşti!';
    } else if (index === 4) {
        floorConfig.miniBoss = 'cerberus';
    } else if (index === 5) {
        floorConfig.miniBoss = 'fallen_cherub';
    } else if (index === 6 || index === 7) {
        floorConfig.miniBoss = Math.random() < 0.5 ? 'cerberus' : 'fallen_cherub';
        floorConfig.name = `${index + 1}. Kat: DÜĞÜM NOKTASI (BOSS)`;
        floorConfig.subtitle = 'Zindanın kapıda bekleyen başka bir patronu var!';
    }

    scene.background.setHex(floorConfig.fogColor);
    scene.fog.color.setHex(floorConfig.fogColor);
    ambientLight.color.setHex(floorConfig.ambientColor);
    ambientLight.intensity = floorConfig.theme === 'treachery' ? 0.32 : 0.48;
    dirLight.color.setHex(floorConfig.ambientColor);
    dirLight.intensity = floorConfig.theme === 'limbo' ? 0.72 : 0.9;

    arena.buildFloor(floorConfig);
    enemyManager.spawnFloorWave(floorConfig, arena.routeStart, arena.routeDirection);
    player.resetPositionForNewFloor(
        arena.routeStart,
        arena.routeAxis === 'x' ? -Math.PI / 2 : 0
    );

    ui.floorTitle.textContent = floorConfig.name;
    ui.floorSubtitle.textContent = floorConfig.subtitle;
    ui.portalHint.style.display = 'none';
    ui.portalHint.textContent = 'KAPI AÇILDI — KARŞI UÇTAKİ İNİŞ KAPISINA ULAŞ';
    ui.traderHint.style.display = 'none';
}

function prepareTraderStock() {
    const featuredSword = pickSwordByFloorRarity(currentFloorIndex + 1);

    traderStock = [
        { kind: 'sword', item: featuredSword, bought: false },
        { kind: 'potion', title: '🧪 Cehennem İksiri', desc: '+60 Can yeniler ve +10 Maksimum Can verir.', price: 50, bought: false },
        { kind: 'charm', title: '🔮 Kadim Tılsım', desc: 'Tüm kılıç hasarını kalıcı olarak %20 artırır.', price: 95, bought: false },
    ];
}

function openTraderShop() {
    gameState = 'trader';
    document.exitPointerLock();
    renderTraderShop();
    ui.traderScreen.style.display = 'flex';
}

function renderTraderShop() {
    ui.traderGold.textContent = player.stats.gold;
    ui.traderCards.innerHTML = '';

    traderStock.forEach((entry) => {
        const card = document.createElement('div');
        card.className = 'upgrade-card';

        if (entry.kind === 'sword') {
            const sw = entry.item;
            const r = RARITIES[sw.rarity];
            card.style.borderColor = r.color;
            card.innerHTML = `
                <div>
                    <span class="rarity-badge" style="background:${r.bg}; color:${r.color};">${r.label}</span>
                    <h3 style="color:${r.color}">${sw.emoji} ${sw.name}</h3>
                    <p>${sw.description}<br>Hasar: <b>${sw.damage}</b> | Menzil: <b>${sw.range}</b></p>
                    <div class="skill-box">✨ <b>${sw.skillName}:</b> ${sw.skillDesc}</div>
                </div>
                <button class="buy-btn" ${entry.bought || player.stats.gold < sw.price ? 'disabled' : ''}>
                    ${entry.bought ? '✅ Satın Alındı' : `🪙 ${sw.price} Altın`}
                </button>
            `;
            card.querySelector('button').onclick = () => {
                if (player.stats.gold >= sw.price && !entry.bought) {
                    player.stats.gold -= sw.price;
                    entry.bought = true;
                    swordController.equipSword(sw);
                    sound.playCoin();
                    updateSwordLabel();
                    renderTraderShop();
                }
            };
        } else {
            card.style.borderColor = '#ffd700';
            card.innerHTML = `
                <div>
                    <span class="rarity-badge" style="background:rgba(255,215,0,0.2); color:#ffd700;">Tacir Eşyası</span>
                    <h3 style="color:#ffd700">${entry.title}</h3>
                    <p>${entry.desc}</p>
                </div>
                <button class="buy-btn" ${entry.bought || player.stats.gold < entry.price ? 'disabled' : ''}>
                    ${entry.bought ? '✅ Satın Alındı' : `🪙 ${entry.price} Altın`}
                </button>
            `;
            card.querySelector('button').onclick = () => {
                if (player.stats.gold >= entry.price && !entry.bought) {
                    player.stats.gold -= entry.price;
                    entry.bought = true;
                    sound.playCoin();
                    if (entry.kind === 'potion') {
                        player.stats.maxHealth += 10;
                        player.stats.health = Math.min(player.stats.maxHealth, player.stats.health + 60);
                    } else {
                        player.stats.damageBonus += 0.20;
                    }
                    renderTraderShop();
                }
            };
        }
        ui.traderCards.appendChild(card);
    });
}

document.getElementById('btn-close-trader').onclick = () => {
    ui.traderScreen.style.display = 'none';
    gameState = 'playing';
    canvas.requestPointerLock();
};

function openUpgradeMenu() {
    gameState = 'upgrade';
    document.exitPointerLock();

    const randomSword = pickSwordByFloorRarity(currentFloorIndex);
    const pickedPassives = pickUpgradesByFloorRarity(currentFloorIndex, 2);

    const options = [
        { type: 'sword', data: randomSword },
        { type: 'passive', data: pickedPassives[0] },
        { type: 'passive', data: pickedPassives[1] },
    ];

    ui.upgradeCards.innerHTML = '';
    options.forEach(opt => {
        const card = document.createElement('div');
        card.className = 'upgrade-card';

        if (opt.type === 'sword') {
            const sw = opt.data;
            const r = RARITIES[sw.rarity];
            card.style.borderColor = r.color;
            card.innerHTML = `
                <div>
                    <span class="rarity-badge" style="background:${r.bg}; color:${r.color};">${r.label} Kılıç</span>
                    <h3 style="color:${r.color}">${sw.emoji} ${sw.name}</h3>
                    <p>${sw.description}<br>Hasar: <b>${sw.damage}</b> | Menzil: <b>${sw.range}</b></p>
                    <div class="skill-box">✨ <b>${sw.skillName}:</b> ${sw.skillDesc}</div>
                </div>
                <span style="font-size:12px; color:${r.color}; font-weight:700;">⚔️ Kılıcı Kuşan</span>
            `;
            card.onclick = () => {
                swordController.equipSword(sw);
                sound.playSkill();
                updateSwordLabel();
                proceedToNextFloor();
            };
        } else {
            const up = opt.data;
            const r = RARITIES[up.rarity || 'common'];
            card.style.borderColor = r.color;
            card.innerHTML = `
                <div>
                    <span class="rarity-badge" style="background:${r.bg}; color:${r.color};">${r.label} Güçlendirme</span>
                    <h3 style="color:${r.color}">${up.title}</h3>
                    <p>${up.description}</p>
                </div>
                <span style="font-size:12px; color:${r.color}; font-weight:700;">✨ Kartı Seç</span>
            `;
            card.onclick = () => {
                up.apply(player.stats);
                sound.playCoin();
                proceedToNextFloor();
            };
        }
        ui.upgradeCards.appendChild(card);
    });

    ui.upgradeScreen.style.display = 'flex';
}

function proceedToNextFloor() {
    ui.upgradeScreen.style.display = 'none';
    swordController.clearEffects();
    loadFloor(currentFloorIndex + 1);
    saveProgress(currentFloorIndex + 1, 0);
    gameState = 'playing';
    canvas.requestPointerLock();
}

function returnToMainMenu() {
    document.exitPointerLock();
    gameState = 'menu';
    enemyManager.clearAll();
    swordController.clearEffects();
    swordController.handGroup.visible = false;

    ui.hud.style.display = 'none';
    ui.pauseScreen.style.display = 'none';
    ui.gameoverScreen.style.display = 'none';
    ui.victoryScreen.style.display = 'none';
    ui.upgradeScreen.style.display = 'none';
    ui.traderScreen.style.display = 'none';
    ui.startScreen.style.display = 'flex';

    loadFloor(0);
    enemyManager.clearAll();
    loadBestStats();
}

// Sandık açıldığında şık dönen animasyonlu kartla güçlendirme verir!
function openChestReward(isBossChest) {
    gameState = 'chest';
    document.exitPointerLock();
    sound.playSkill();

    // Boss sandığı yüksek kat havuzundan ödül verir; Epik/Efsanevi garanti değildir.
    const picked = pickUpgradesByFloorRarity(isBossChest ? 5 : currentFloorIndex + 1, 1)[0];
    pendingChestUpgrade = picked;
    const r = RARITIES[picked.rarity || 'rare'];

    ui.chestCardHolder.innerHTML = `
        <div class="upgrade-card chest-card-anim" style="border-color:${r.color}; width:300px; cursor:default;">
            <div>
                <span class="rarity-badge" style="background:${r.bg}; color:${r.color};">${isBossChest ? '👑 BOSS SANDIĞI • ' : ''}${r.label} Güçlendirme</span>
                <h3 style="color:${r.color}; font-size:20px;">${picked.title}</h3>
                <p style="font-size:14px;">${picked.description}</p>
            </div>
        </div>
    `;
    ui.chestScreen.style.display = 'flex';
}

document.getElementById('btn-claim-chest').onclick = () => {
    if (pendingChestUpgrade) {
        pendingChestUpgrade.apply(player.stats);
        pendingChestUpgrade = null;
        sound.playCoin();
    }
    ui.chestScreen.style.display = 'none';
    gameState = 'playing';
    canvas.requestPointerLock();
};

function startNewRun() {
    sound.startMusic();
    player.resetAll();
    swordController.clearEffects();
    swordController.equipSword(SWORDS.rusty);
    swordController.handGroup.visible = true;
    updateSwordLabel();
    runKills = 0;
    ui.startScreen.style.display = 'none';
    ui.pauseScreen.style.display = 'none';
    ui.gameoverScreen.style.display = 'none';
    ui.victoryScreen.style.display = 'none';
    ui.traderScreen.style.display = 'none';
    ui.chestScreen.style.display = 'none';
    ui.hud.style.display = 'block';

    loadFloor(0);
    saveProgress(1, 0);
    gameState = 'playing';
    canvas.requestPointerLock();
}

document.getElementById('btn-start').onclick = startNewRun;
document.getElementById('btn-restart').onclick = startNewRun;
document.getElementById('btn-play-again').onclick = startNewRun;
document.getElementById('btn-resume').onclick = () => {
    ui.pauseScreen.style.display = 'none';
    canvas.requestPointerLock();
};
document.getElementById('btn-return-menu').onclick = returnToMainMenu;
document.getElementById('btn-gameover-menu').onclick = returnToMainMenu;
document.getElementById('btn-victory-menu').onclick = returnToMainMenu;

function updateHUD() {
    const hp = Math.ceil(player.stats.health);
    const maxHp = Math.ceil(player.stats.maxHealth);
    ui.healthText.textContent = `${hp} / ${maxHp}`;
    ui.healthFill.style.width = `${(hp / maxHp) * 100}%`;
    ui.goldLabel.textContent = `🪙 Altın: ${player.stats.gold}`;
    const targetX = arena.portalPosition.x - player.position.x;
    const targetZ = arena.portalPosition.z - player.position.z;
    const targetYaw = Math.atan2(-targetX, -targetZ);
    const bearing = (targetYaw - player.yaw) * 180 / Math.PI;
    ui.routeArrow.style.transform = `rotate(${bearing}deg)`;

    const remaining = enemyManager.enemies.length;
    ui.enemyCounter.textContent = remaining > 0
        ? `👹 Kalan Düşman: ${remaining}`
        : `✅ Kat Temizlendi! Portala Gir!`;

    if (player.dashCooldownTimer <= 0) {
        ui.dashStatus.textContent = '💨 Dash [Shift]: HAZIR';
        ui.dashStatus.style.color = '#4fc3f7';
    } else {
        ui.dashStatus.textContent = `⏳ Dash: ${player.dashCooldownTimer.toFixed(1)}s`;
        ui.dashStatus.style.color = '#888';
    }

    const sw = swordController.currentSword;
    if (swordController.skillCooldownTimer <= 0) {
        ui.skillStatus.textContent = `✨ ${sw.skillName} [Sağ Tık/Q]: HAZIR`;
        ui.skillStatus.style.color = '#ffb300';
    } else {
        ui.skillStatus.textContent = `⏳ ${sw.skillName}: ${swordController.skillCooldownTimer.toFixed(1)}s`;
        ui.skillStatus.style.color = '#888';
    }

    // Mini-Boss / Final Boss Can Barı
    const activeBoss = enemyManager.getActiveBoss();
    if (activeBoss) {
        ui.bossHud.style.display = 'block';
        ui.bossName.textContent = activeBoss.name;
        ui.bossFill.style.width = `${Math.max(0, (activeBoss.health / activeBoss.maxHealth) * 100)}%`;
    } else {
        ui.bossHud.style.display = 'none';
    }
}

function gameLoop() {
    requestAnimationFrame(gameLoop);
    const dt = Math.min(clock.getDelta(), 0.05);
    gameTime += dt;

    if (gameState === 'menu') {
        arena.update(dt, gameTime, new THREE.Vector3(0, 0, 0));
        const camAngle = gameTime * 0.18;
        camera.position.set(Math.sin(camAngle) * 32, 13, Math.cos(camAngle) * 32);
        camera.lookAt(0, 3, 0);
        renderer.render(scene, camera);
        return;
    }

    if (gameState === 'playing') {
        ui.pauseScreen.style.display = player.isPointerLocked ? 'none' : 'flex';

        if (bossWarningTimer > 0) {
            bossWarningTimer -= dt;
            if (bossWarningTimer <= 0) ui.bossWarning.style.display = 'none';
        }

        if (player.isPointerLocked) {
            player.update(dt, arena.pillars, arena);
            arena.update(dt, gameTime, player.position);

            if (player.leftClickPressed) {
                const swung = swordController.trySwing(
                    player.position,
                    player.getForwardVector(),
                    player.stats,
                    enemyManager.enemies,
                    enemyManager.fireballs,
                    (hitCount, anyMetallic) => {
                        if (anyMetallic) {
                            sound.playMetalClang(); // Zırhlıya / kalkana vurunca DEMİR SESİ!
                            screenShake = 0.16;
                        } else if (hitCount > 0) {
                            sound.playFleshHit(); // Normal düşmana vurunca tok vuruş sesi!
                            screenShake = 0.12;
                        } else {
                            sound.playSlash(); // Boşa savurunca rüzgar sesi!
                        }

                        const crosshair = document.getElementById('crosshair');
                        if (crosshair) {
                            crosshair.classList.remove('swing-hit', 'swing-miss');
                            void crosshair.offsetWidth;
                            crosshair.classList.add(hitCount > 0 ? 'swing-hit' : 'swing-miss');
                        }
                    }
                );
                if (swung) { /* Ses callback içinde çalındı */ }
            }

            if (player.skillPressed) {
                player.skillPressed = false;
                const used = swordController.trySkill(player, enemyManager.enemies, () => {
                    sound.playSkill();
                    screenShake = 0.24;
                });
                if (used) { /* Yetenek kullanıldı */ }
            }

            swordController.update(dt, player.isMoving, gameTime, enemyManager.enemies, player);

            const prevEnemies = enemyManager.enemies.length;
            enemyManager.update(dt, player, {
                onPlayerHit: () => {
                    sound.playPlayerHurt();
                    screenShake = 0.28;
                    ui.damageFlash.style.opacity = '1';
                    setTimeout(() => { ui.damageFlash.style.opacity = '0'; }, 160);
                },
                onGoldCollected: () => {
                    sound.playCoin();
                },
                onBossWarning: () => {
                    sound.playBossWarning();
                    bossWarningTimer = 1.05;
                    ui.bossWarning.textContent = '⚠️ ÖZEL SALDIRI! YANA DASH AT [Shift] VEYA ZIPLA!';
                    ui.bossWarning.style.display = 'block';
                },
                onBossRingExplode: (pos) => {
                    sound.playSkill();
                    swordController.spawnShockwave(pos, 0xff1744, 13);
                    screenShake = 0.35;
                },
                onBossPhase2: (pos) => {
                    sound.playBossWarning();
                    sound.playSkill();
                    swordController.spawnShockwave(pos, 0xffd54f, 16);
                    screenShake = 0.5;
                    bossWarningTimer = 2.4;
                    ui.bossWarning.textContent = '🔥 DÜŞMÜŞ BAŞMELEK 2. FAZA GEÇTİ! DİKKAT!';
                    ui.bossWarning.style.display = 'block';
                },
                onChestOpened: (isBossChest) => {
                    openChestReward(isBossChest);
                },
            });

            if (enemyManager.enemies.length < prevEnemies) {
                const killedNow = prevEnemies - enemyManager.enemies.length;
                runKills += killedNow;
                if (player.stats.killHeal > 0) {
                    player.stats.health = Math.min(player.stats.maxHealth, player.stats.health + player.stats.killHeal * killedNow);
                }
                saveProgress(currentFloorIndex + 1, killedNow);
            }

            if (screenShake > 0) {
                screenShake -= dt;
                camera.position.x += (Math.random() - 0.5) * 0.22;
                camera.position.y += (Math.random() - 0.5) * 0.22;
            }

            if (enemyManager.enemies.length === 0) {
                if (currentFloorIndex === HELL_FLOORS.length - 1) {
                    gameState = 'victory';
                    document.exitPointerLock();
                    ui.victoryScreen.style.display = 'flex';
                } else {
                    if (!floorClearedHandled) {
                        floorClearedHandled = true;
                        arena.openPortal();
                        ui.portalHint.style.display = 'block';

                        if (Math.random() < (currentFloorIndex === 0 ? 0.45 : 0.6)) {
                            arena.spawnTrader();
                            prepareTraderStock();
                        }
                    }

                    if (arena.traderActive) {
                        const distTrader = Math.hypot(
                            player.position.x - arena.traderPosition.x,
                            player.position.z - arena.traderPosition.z
                        );
                        ui.traderHint.style.display = distTrader < 4.5 ? 'block' : 'none';
                        if (distTrader < 4.5 && player.interactPressed) {
                            player.interactPressed = false;
                            openTraderShop();
                        }
                    }
                    player.interactPressed = false;

                    const distToPortal = Math.hypot(
                        player.position.x - arena.portalPosition.x,
                        player.position.z - arena.portalPosition.z
                    );
                    if (distToPortal < 2.7) {
                        openUpgradeMenu();
                    }
                }
            } else {
                player.interactPressed = false;
            }

            if (player.stats.health <= 0) {
                gameState = 'gameover';
                document.exitPointerLock();
                ui.gameoverInfo.textContent = `${HELL_FLOORS[currentFloorIndex].name} katında düştün. Bu koşuda ${runKills} iblis kestin.`;
                ui.gameoverScreen.style.display = 'flex';
            }

            updateHUD();
        }
    }

    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

swordController.equipSword(SWORDS.rusty);
swordController.handGroup.visible = false;
updateSwordLabel();
arena.buildFloor(HELL_FLOORS[0]);
loadBestStats();
gameLoop();

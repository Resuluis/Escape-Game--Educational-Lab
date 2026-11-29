// Core balance & scenario configuration for "Vadi Kaçışı 2035"

export const WORLD = {
  LENGTH: 1220,          // Total valley length along -Z
  GOAL_Z: -1160,         // Safe Outpost (Tahliye Tepesi) location
  START_Z: -10,
  ROAD_HALF_WIDTH: 4.8,  // Narrow organic rural forest trail (patika)
  VALLEY_HALF_WIDTH: 190, // Wide scenic valley floor with foothills & side trails
  MAX_X_OFFSET: 105,     // Clamped inside widened valley floor
};

// Side trail & main trail archetypes
export const SIDE_TRAIL_TYPES = {
  foothill: { label: 'Dağ Eteği Patikası', speedMult: 0.94, danger: true },
  forest: { label: 'Orman Yan Patikası', speedMult: 0.86, danger: false },
  service: { label: 'Bozuk Servis Yolu', speedMult: 0.90, danger: true },
};

// Progressive difficulty & friction scaling across procedural levels
export const DIFFICULTY_PRESETS = {
  easy: {
    id: 'easy',
    label: 'KOLAY',
    tag: 'YENİ OYUNCU',
    desc: 'İlk kez oynayanlar için ideal: daha yavaş sürü ve zombiler, %40 daha az hasar, +%25 gövde & can ve ekstra başlangıç malzemesi.',
    zombieSpeedMult: 0.72,
    hordeSpeedMult: 0.65,
    zombieDensityMult: 0.74,
    zombieDamageMult: 0.60,
    vehicleDamageMult: 0.62,
    batteryDrainMult: 0.72,
    staminaRegenMult: 1.35,
    maxHealthBonus: 25,
    hullMult: 1.25,
    batteryMult: 1.2,
    bonusConsumables: { battery: 2, scrap: 2, medkit: 2 },
    bottleAmmoBonus: 3,
  },
  normal: {
    id: 'normal',
    label: 'NORMAL',
    tag: 'STANDART',
    desc: 'Önerilen hayatta kalma dengesi: klasik sürü baskısı, dengeli kaynak yönetimi ve kurtarma kararları.',
    zombieSpeedMult: 1.0,
    hordeSpeedMult: 1.0,
    zombieDensityMult: 1.0,
    zombieDamageMult: 1.0,
    vehicleDamageMult: 1.0,
    batteryDrainMult: 1.0,
    staminaRegenMult: 1.0,
    maxHealthBonus: 0,
    hullMult: 1.0,
    batteryMult: 1.0,
    bonusConsumables: { battery: 0, scrap: 0, medkit: 0 },
    bottleAmmoBonus: 0,
  },
  hard: {
    id: 'hard',
    label: 'ZOR',
    tag: 'USTA',
    desc: 'Acımasız kaçış: daha hızlı ve kalabalık sürü, +%35 düşman hasarı, hızlı batarya tüketimi ve kısıtlı malzeme.',
    zombieSpeedMult: 1.18,
    hordeSpeedMult: 1.25,
    zombieDensityMult: 1.22,
    zombieDamageMult: 1.35,
    vehicleDamageMult: 1.25,
    batteryDrainMult: 1.2,
    staminaRegenMult: 0.85,
    maxHealthBonus: 0,
    hullMult: 0.9,
    batteryMult: 0.92,
    bonusConsumables: { battery: 0, scrap: 0, medkit: 0 },
    bottleAmmoBonus: -1,
  },
};

export function getDifficultyConfig(id = 'normal') {
  return DIFFICULTY_PRESETS[id] || DIFFICULTY_PRESETS.normal;
}

export function getLevelConfig(level = 1) {
  const lv = Math.max(1, Math.floor(level));
  const step = lv - 1;
  return {
    level: lv,
    frictionMult: Math.min(1.75, 1.0 + step * 0.14),       // Surface drag / rolling friction multiplier
    slopeAmp: Math.min(1.7, 1.0 + step * 0.14),            // Hill & dip vertical relief scale
    hazardDensity: Math.min(2.1, 1.0 + step * 0.22),       // Mud, pothole & broken road frequency
    obstacleDensity: Math.min(2.2, 1.0 + step * 0.24),     // Destructible & upgrade-gated obstacles
    zombieSpeedMult: Math.min(1.45, 1.0 + step * 0.08),    // Zombie movement speed scaling
    hordeSpeedMult: Math.min(1.55, 1.0 + step * 0.10),     // Pursuing horde pressure scaling
  };
}

export const VEHICLE = {
  MAX_SPEED: 25.0,
  REVERSE_SPEED: 10.5,
  ACCEL: 24.5,
  BRAKE: 33.0,
  DRAG_ROAD: 2.3,
  DRAG_OFFROAD: 3.9,
  DRAG_MUD: 6.4,
  DRAG_ROCKY: 3.1,
  OFFROAD_SPEED_MULT: 0.72,
  MUD_SPEED_MULT: 0.56,
  ROCKY_SPEED_MULT: 0.82,
  TURN_RATE: 2.48,
  MAX_BATTERY: 100,
  BATTERY_DRAIN_MOVE: 1.05,     // Per second at full throttle
  BATTERY_DRAIN_IDLE: 0.08,
  SOLAR_TRICKLE: 0.42,          // Gentle passive solar roof recharge when stopped in sun!
  MAX_HULL: 100,
  MAX_SEATS: 4,                 // Comfortable seats before overload penalty
  PULSE_COOLDOWN: 5.5,          // Acoustic sonic horn repulsor cooldown (seconds)
  PULSE_RADIUS: 13.5,
  PULSE_COST: 4.5,              // Small battery burst for sonic wave
  MAX_NITRO: 100,
  NITRO_DRAIN: 24,              // Nitro per second while boosting
  NITRO_SPEED_MULT: 1.44,
  NITRO_ACCEL_MULT: 2.05,
  COMBO_WINDOW: 3.6,            // Seconds to chain next zombie ram hit
  NITRO_PER_HIT: 14,
  NITRO_COMBO_STEP: 4,
};

export const VEHICLE_MODELS = [
  {
    id: 'pickup',
    name: 'KAÇIŞ-35 Pickup',
    kicker: 'DENGELİ ELEKTRİKLİ KAMYONET',
    desc: 'Açık kasalı çok yönlü tahliye aracı. Dengeli hız, sağlam şasi ve kasa kapasitesi.',
    maxSeats: 4,
    maxSpeed: 25.0,
    reverseSpeed: 10.5,
    accel: 24.5,
    brake: 33.0,
    turnRate: 2.48,
    maxHull: 100,
    maxBattery: 100,
    offroadMult: 1.0,
    mudMult: 1.0,
    rockyMult: 1.0,
    ramDamageTakenMult: 1.0,
    defaultColor: 0xd97925,
    halfW: 1.18,
    halfL: 2.68,
    wheelRadius: 0.58,
    trackX: 1.14,
    frontZ: -1.68,
    rearZ: 1.54,
  },
  {
    id: 'buggy',
    name: 'ÇÖL BÖCEĞİ Buggy',
    kicker: 'HAFİF SÜPER HIZLI RALLİ',
    desc: 'Boru kafesli hafif arazi aracı. Çok yüksek hız ve dönüş çevikliği, düşük yolcu kapasitesi.',
    maxSeats: 2,
    maxSpeed: 31.5,
    reverseSpeed: 13.0,
    accel: 33.0,
    brake: 38.0,
    turnRate: 3.05,
    maxHull: 75,
    maxBattery: 85,
    offroadMult: 1.24,
    mudMult: 1.18,
    rockyMult: 1.22,
    ramDamageTakenMult: 1.25,
    defaultColor: 0xe6a11e,
    halfW: 1.12,
    halfL: 2.22,
    wheelRadius: 0.56,
    trackX: 1.12,
    frontZ: -1.38,
    rearZ: 1.26,
  },
  {
    id: 'suv',
    name: 'KANYON SUV 4x4',
    kicker: 'DAĞ & ÇAMUR USTASI',
    desc: 'Yüksek torklu 4x4 arazi cipi. Engebeli dağ, çamur ve kayalık geçişlerde üstün tutunma.',
    maxSeats: 5,
    maxSpeed: 23.5,
    reverseSpeed: 10.0,
    accel: 23.0,
    brake: 32.0,
    turnRate: 2.38,
    maxHull: 135,
    maxBattery: 115,
    offroadMult: 1.24,
    mudMult: 1.32,
    rockyMult: 1.25,
    ramDamageTakenMult: 0.78,
    defaultColor: 0x4e731e,
    halfW: 1.2,
    halfL: 2.52,
    wheelRadius: 0.6,
    trackX: 1.16,
    frontZ: -1.56,
    rearZ: 1.44,
  },
  {
    id: 'van',
    name: 'TAHLİYE MİNİBÜSÜ',
    kicker: '7 YOLCULU KURTARMA VANI',
    desc: 'Geniş kapalı kabinli ekip minibüsü. En yüksek yolcu kapasitesiyle tüm kazazedeleri taşır.',
    maxSeats: 7,
    maxSpeed: 21.0,
    reverseSpeed: 9.0,
    accel: 19.5,
    brake: 29.5,
    turnRate: 2.08,
    maxHull: 125,
    maxBattery: 125,
    offroadMult: 0.92,
    mudMult: 0.9,
    rockyMult: 0.92,
    ramDamageTakenMult: 0.85,
    defaultColor: 0x27948d,
    halfW: 1.24,
    halfL: 2.86,
    wheelRadius: 0.56,
    trackX: 1.18,
    frontZ: -1.78,
    rearZ: 1.66,
  },
  {
    id: 'armored_truck',
    name: 'DEMİR KALE Zırhlı',
    kicker: 'AĞIR ZOMBİ BİÇİCİ',
    desc: 'Güçlendirilmiş ağır tahliye kamyonu. Devasa gövde dayanıklılığı ve ezici çarpma direnci.',
    maxSeats: 6,
    maxSpeed: 20.5,
    reverseSpeed: 8.5,
    accel: 18.8,
    brake: 31.0,
    turnRate: 1.9,
    maxHull: 180,
    maxBattery: 130,
    offroadMult: 1.08,
    mudMult: 1.12,
    rockyMult: 1.15,
    ramDamageTakenMult: 0.5,
    defaultColor: 0x3b444c,
    halfW: 1.3,
    halfL: 2.95,
    wheelRadius: 0.64,
    trackX: 1.24,
    frontZ: -1.82,
    rearZ: 1.72,
  },
];

export const VEHICLE_UPGRADES = [
  {
    id: 'snowPlow',
    name: 'Şeritli Kar Bıçağı',
    icon: 'plow',
    desc: 'Sarı-siyah şeritli ağır ön bıçak. Ezme hasarını %65 azaltır, zombileri daha sert savurur.',
    badge: 'EZME +',
    tier: 3,
    cost: { parts: 5, scrap: 2 },
  },
  {
    id: 'monsterWheels',
    name: 'Dev Arazi Tekerlekleri',
    icon: 'wheel',
    desc: 'Yükseltilmiş süspansiyon ve dev lastikler. Çamurda +32% çekiş & engellerin üzerinden geçer.',
    badge: 'PROP GEÇİŞ',
    tier: 3,
    cost: { parts: 5, scrap: 2 },
  },
  {
    id: 'armoredDoors',
    name: 'Zırhlı Kapı & Vizör',
    icon: 'armor',
    desc: 'Cıvatalı yan zırh plakaları ve mazgallı ön cam vizörü. +40 Max Gövde & %35 darbe direnci.',
    badge: 'ZIRH +',
    tier: 3,
    cost: { parts: 6, scrap: 2, medkit: 1 },
  },
  {
    id: 'roofFuelRack',
    name: 'Tavan Yakıt Rafı',
    icon: 'fuelRack',
    desc: 'Yedek yakıt bidonları, tavan sepeti ve LED bar. +35% Enerji kapasitesi & düşük tüketim.',
    badge: 'MENZİL +',
    tier: 2,
    cost: { parts: 3, battery: 2 },
  },
  {
    id: 'dualExhaust',
    name: 'Nitro İçin Çift Egzoz',
    icon: 'exhaust',
    desc: 'Çift nitro egzoz çıkışı. +30% Nitro hız/ivme patlaması ve +35% Combo nitro kazancı.',
    badge: 'NİTRO +',
    tier: 2,
    cost: { parts: 4, scrap: 1, battery: 1 },
  },
  {
    id: 'roofLightBar',
    name: 'Tepe Projektör Barı',
    icon: 'lightbar',
    desc: '4\'lü LED tavan projektörü ve güçlü ön ışık huzmesi.',
    badge: 'IŞIK +',
    tier: 1,
    cost: { parts: 2, battery: 1 },
  },
  {
    id: 'policeBeacon',
    name: 'Çakar Tepe Lambası',
    icon: 'beacon',
    desc: 'Kırmızı-mavi acil çakar lambası; siren kornası ve +20 ek gövde zırhı sağlar.',
    badge: 'ÇAKAR +',
    tier: 2,
    cost: { parts: 4, battery: 1 },
  },
  {
    id: 'rearRollCage',
    name: 'Arka Kafes & Stepne',
    icon: 'cage',
    desc: 'Tüp koruma kafesi ve yedek arazi lastiği. +25 Max Gövde ve arka darbe koruması.',
    badge: 'KAFES +',
    tier: 1,
    cost: { parts: 3, scrap: 1 },
  },
  {
    id: 'frontWinch',
    name: 'Ön Vinç & Koruma Demiri',
    icon: 'winch',
    desc: 'Ağır ön koruma demiri ve vinç. +15% kalkış ivmesi ve önden darbe koruması.',
    badge: 'VİNÇ +',
    tier: 1,
    cost: { parts: 3, scrap: 1 },
  },
];

export const ECONOMY = {
  START_INVENTORY: { battery: 1, scrap: 1, medkit: 1, parts: 0 },
  COMBO_PARTS_STEP: 3,       // Award +1 Hurda Parça every 3 chained zombie KOs (x3, x6, x9...)
  HEAVY_ZOMBIE_PARTS: 1,     // Bruiser / Behemoth KOs drop +1 Hurda Parça (+2 for Behemoth)
  SELL_TO_PARTS: {
    battery: 2,              // 1 Enerji Hücresi -> +2 Hurda Parça
    scrap: 2,                // 1 Tamir Kiti -> +2 Hurda Parça
    medkit: 2,               // 1 Medkit -> +2 Hurda Parça
  },
  BUY_SUPPLY_PARTS_COST: {
    battery: 2,              // 2 Hurda Parça -> +1 Enerji Hücresi
    scrap: 2,                // 2 Hurda Parça -> +1 Tamir Kiti
    medkit: 2,               // 2 Hurda Parça -> +1 Medkit
  },
  FIELD_TUNEUP_COST: { parts: 2 }, // Quick roadside hull +40 & battery +30 tune-up
};

export const TRADER_NPC = {
  id: 'trader-kaya',
  name: 'Hurdacı Kaya',
  role: 'Gezgin Parça Tüccarı',
  roleIcon: 'trader',
  coatColor: 0x9a3412,
  hatColor: 0xca8a04,
};

// 3 fortified roadside barter outposts placed cleanly clear of landmarks, camps & river
export const TRADER_OUTPOSTS = [
  {
    id: 'outpost-pine',
    z: -298,
    sideOffset: -11.8,
    label: 'Çamlı Kavşak Tezgâhı',
    zoneHint: 'Çamlı Vadi çıkışı',
    defaultShout: 'HURDA GETİR, PARÇA TAKAYIM EVLAT!',
  },
  {
    id: 'outpost-rocky',
    z: -682,
    sideOffset: -12.2,
    label: 'Kayalık Geçit Atölyesi',
    zoneHint: 'Kayalık Yamaçlar ortası',
    defaultShout: 'KESTİRMEDEN GELDİM! ZIRH & TEKER BURADA!',
  },
  {
    id: 'outpost-pass',
    z: -962,
    sideOffset: -11.8,
    label: 'Sürü Geçidi Son Tezgâhı',
    zoneHint: 'Tahliye Tepesi öncesi son durak',
    defaultShout: 'SON DURAK! TAHLİYE ÖNCESİ SON MODİFİYE!',
  },
];

export const VEHICLE_PART_META = {
  hood: 'Kaput',
  engine: 'Motor',
  bumper: 'Ön Tampon',
  tailgate: 'Arka Kaporta',
  rearBumper: 'Arka Tampon',
  doorL: 'Sol Kapı',
  doorR: 'Sağ Kapı',
  wheelFL: 'Ön Sol Teker',
  wheelFR: 'Ön Sağ Teker',
  wheelRL: 'Arka Sol Teker',
  wheelRR: 'Arka Sağ Teker',
  snowPlow: 'Kar Bıçağı',
  monsterWheels: 'Dev Teker Kit',
  armoredDoors: 'Zırhlı Kapı & Vizor',
  roofFuelRack: 'Yakıt Varilleri',
  dualExhaust: 'Çift Nitro Egzoz',
  roofLightBar: 'Tepe Projektör',
  policeBeacon: 'Çakar Lamba',
  rearRollCage: 'Arka Kafes',
  frontWinch: 'Ön Vinç',
};

export const PLAYER = {
  WALK_SPEED: 6.0,                    // Baz yürüme hızı (m/s) — runner'dan (6.4) yürüyerek kaçılamaz, koşu bir karar olur
  SPRINT_SPEED: 11.4,                 // Koşu (sprint) hızı (m/s)
  MAX_HEALTH: 100,                    // Maksimum oyuncu canı
  MAX_STAMINA: 100,                   // Maksimum dayanıklılık (%100)
  STAMINA_DRAIN: 24,                  // Koşarken saniyedeki stamina tüketimi (%/sn)
  STAMINA_REGEN: 19,                  // Genel/araç içi stamina yenilenme hızı (%/sn)
  STAMINA_REGEN_WALK: 13,             // Yürürken stamina yenilenme hızı (%/sn)
  STAMINA_REGEN_IDLE: 24,             // Hareketsiz dururken stamina yenilenme hızı (%/sn)
  STAMINA_EXHAUST_RECOVER_THRESHOLD: 25, // %0'a düşünce tekrar koşabilmek için gereken minimum eşik (%)
  MIN_HEALTH_SPEED_MULT: 0.55,        // Can %0'a yaklaştığında uygulanacak en düşük hız çarpanı
  EXHAUST_SPEED_MULT: 0.8,            // Stamina tükenmişken (kilitliyken) yürüme hız çarpanı
  USE_INERTIA: true,                  // Yumuşak hızlanma/yavaşlama (false = anında başla-dur)
  ACCEL: 30,                          // Hızlanma ivmesi (m/s²)
  DECEL: 38,                          // Tuş bırakınca durma ivmesi (m/s²)
  SMOOTH_TERRAIN: true,               // Çamur/kayalık kenarlarında kademeli yavaşlama (yoğunluğa göre)
  STILLNESS_SILENCE_DELAY: 2.2,       // Hareketsiz kalınca sessizliğe geçme süresi (X saniye)
  WALK_NOISE_RADIUS: 12.0,            // Yürürken oluşan ses yarıçapı (m)
  SPRINT_NOISE_RADIUS: 21.0,          // Koşarken oluşan ses yarıçapı (m)
  IDLE_NOISE_RADIUS: 6.5,             // Durduktan hemen sonraki (sessizleşmeden önceki) ses yarıçapı (m)
  TAUNT_COOLDOWN: 3.5,                // Taunt (dikkat çekme) bekleme süresi (sn)
  TAUNT_RADIUS: 26.0,                 // Taunt ses/uyarı etki yarıçapı (m)
  TAUNT_DURATION: 1.2,                // Taunt görsel/ses dalgası süresi (sn)
  F_ABILITY_COOLDOWN: 2.5,            // [F] Özel yetenek bekleme süresi (sn)
  DASH_STAMINA_COST: 25,              // [Space] Kaçınma/Zıplama stamina tüketimi (%)
  DASH_SPEED: 21.0,                   // [Space] Kaçınma hamle hızı (m/s)
  DASH_DURATION: 0.24,                // [Space] Kaçınma süresi (sn)
  DASH_COOLDOWN: 0.85,                // [Space] Kaçınma bekleme süresi (sn)
  DASH_JUMP_HEIGHT: 0.72,             // [Space] Kaçınma sıçrama yüksekliği (m)
  SHOVE_COOLDOWN: 2.4,
  SHOVE_RADIUS: 4.6,
  ENTER_EXIT_RADIUS: 5.2,
  LOOT_RADIUS: 3.6,
};

// Yaya hareketi için zemin / arazi yavaşlama çarpanları (1.0 = tam hız)
export const TERRAIN_SPEED = {
  trail: 1.0,       // Normal toprak yol / patika
  offroad: 0.78,    // Yol dışı çayır
  tall_grass: 0.72, // Yüksek otluk alan
  mud: 0.54,        // Çamur birikintisi
  swamp: 0.44,      // Derin bataklık
  rocky: 0.84,      // Engebeli kayalık zemin
  water: 0.52,      // Nehir suyu (köprü harici)
};

// Şişe fırlatma, sesle dikkat dağıtma ve doğrudan isabet sersemletme ayarları
export const BOTTLE = {
  MAX_AMMO: 5,              // Başlangıç / maksimum taşınabilir şişe sayısı
  THROW_COOLDOWN: 0.9,      // Şişe fırlatma bekleme süresi (sn)
  THROW_SPEED: 19.5,        // Şişe yatay uçuş hızı (m/sn)
  THROW_ARC_HEIGHT: 3.1,    // Parabolik uçuş tepe yüksekliği (m)
  MAX_THROW_RANGE: 18.0,    // Maksimum fırlatma menzili (m)
  HIT_RADIUS: 1.0,          // Doğrudan düşman çarpışma algılama yarıçapı (m)
  SOUND_RADIUS: 18.0,       // Boş alana düşünce oluşan ses/uyarı alanı yarıçapı (m)
  DISTRACT_DURATION: 5.5,   // Düşmanların şişe sesine yönelip araştırma süresi (sn)
  STUN_DURATION: 3.5,       // Doğrudan isabette düşman sersemleme (stun) süresi (Y saniye)
  DIRECT_DAMAGE: 1,         // Çoklu cana sahip düşmanlara verilen darbe hasarı
};

// Güvenli Bölge (Ateş Çemberi) ayarları
export const FIRE_RING = {
  RADIUS: 6.2,              // Ateş çemberi güvenli alan yarıçapı (m)
  DURATION: 18.0,           // Oyuncunun kurduğu çemberin yanma süresi (sn)
  COOLDOWN: 10.0,           // Yeni ateş çemberi kurma bekleme süresi (sn)
  BORDER_MARGIN: 0.45,      // Zombi çarpışma sınırı için ek güvenlik payı (m)
  WAIT_DISTANCE: 1.1,       // Düşmanların çember dışında bekleme mesafesi (m)
  WAIT_TIMEOUT: 4.5,        // Çember dışında bekledikten sonra devriyeye dönüş süresi (sn)
};

// Zombi algılama (görüş konisi + ses) ve yapay zeka parametreleri
export const ZOMBIE_AI = {
  VISION_RANGE: 16.0,             // Varsayılan doğrudan görüş menzili (m)
  VISION_FOV_DEG: 120,            // İleri yön görüş açısı (derece)
  TAUNT_AGGRO_DURATION: 6.0,      // Taunt sonrası düşmanın oyuncuya kilitlenme süresi (sn)
  ALERT_AGGRO_DURATION: 6.5,      // Howler uluması sonrası diğer zombilerin takip süresi (sn)
  INVESTIGATE_ARRIVE_RADIUS: 1.4, // Şişe ses noktasına varış eşiği (m)
  INVESTIGATE_SPEED_MULT: 0.88,   // Şişe sesine yönelme hız çarpanı
  LOSE_TRACK_TIME: 1.4,           // Algı kesildikten sonra son bilinen yöne devam süresi (sn)
  SEARCH_TIME: 3.5,               // Son görülen noktaya varınca etrafa bakınma süresi (sn)
  PATROL_RADIUS: 4.2,             // Devriye / bekleme gezinme yarıçapı (m)
  PATROL_SPEED: 1.4,              // Devriye yürüyüş hızı (m/sn)
};

// Kalıtım tabanlı 3 ana düşman sınıfının düzenlenebilir parametreleri
export const ENEMY_CLASSES = {
  crawler: {
    id: 'crawler',
    label: 'Crawler',
    speed: 3.2,             // Yavaş kambur yürüyüş hızı (m/s)
    turnRate: 9.0,          // Dönüş hızı (rad/sn)
    visionRange: 14.0,      // Algılama / görüş menzili (m)
    hp: 3,                  // Temel can değeri
    damage: 12,             // Yakın mesafe standart saldırı hasarı
    attackCooldown: 1.35,   // Saldırı aralığı (sn)
    scale: 0.96,            // Model ölçeği
    knockbackResist: 1.0,   // İtme/sendeleme çarpanı
  },
  howler: {
    id: 'howler',
    label: 'Howler',
    speed: 4.1,             // Hareket hızı (m/s)
    turnRate: 10.0,         // Dönüş hızı (rad/sn)
    visionRange: 19.0,      // Geniş algılama menzili (m)
    hp: 2,                  // Can değeri
    damage: 6,              // Zayıf yakın mesafe hasarı (ana rolü alarm)
    attackCooldown: 1.6,    // Saldırı aralığı (sn)
    scale: 1.04,            // İnce uzun siluet ölçeği
    howlRadius: 28.0,       // Uluma ile diğer zombileri çekme yarıçapı (m)
    howlCooldown: 7.0,      // İki uluma arasındaki bekleme süresi (sn)
    howlWindup: 0.65,       // Uluma öncesi hazırlık/uyarı süresi (sn)
    preferredDistance: 9.0, // Alarmcı zombinin korumak istediği güvenli mesafe (m)
    knockbackResist: 1.1,
  },
  behemoth: {
    id: 'behemoth',
    label: 'Behemoth',
    speed: 2.15,            // Çok ağır ve yavaş hareket hızı (m/s)
    turnRate: 1.85,         // Yavaş dönüş hızı (rad/sn) — arkasına kaçınma taktiği!
    visionRange: 15.0,      // Algılama / görüş menzili (m)
    hp: 10,                 // Oldukça yüksek can değeri (HP)
    damage: 34,             // Ağır yakın mesafe darbe hasarı
    attackCooldown: 1.9,    // Ağır vuruş aralığı (sn)
    scale: 1.68,            // Dev mutant gövde ölçeği
    knockbackResist: 0.35,  // Yüksek darbe direnci
  },
  zombie_dog: {
    id: 'zombie_dog',
    label: 'Enfekte Köpek',
    speed: 7.1,             // Çok hızlı saldırgan zombi köpek (Seviye 2+)
    turnRate: 11.5,
    visionRange: 20.0,
    hp: 2,
    damage: 14,
    attackCooldown: 1.05,
    scale: 1.05,
    knockbackResist: 1.15,
  },
  pyro: {
    id: 'pyro',
    label: 'Alev Püskürten',
    speed: 3.4,             // Seviye 3 özel zombi: araca/oyuncuya alev püskürtür
    turnRate: 6.5,
    visionRange: 18.0,
    hp: 4,
    damage: 18,
    attackCooldown: 1.5,
    flameRange: 13.5,       // Alev püskürtme menzili (m)
    flameCooldown: 5.5,     // İki alev saldırısı arası süre (sn)
    flameWindup: 0.7,       // Alev öncesi turuncu parıltı uyarısı (sn)
    scale: 1.14,
    knockbackResist: 0.7,
  },
};

// Temporarily disable checkpoint barrier obstacles and clean-NPC lock checks (set true to re-enable)
export const CHECKPOINT_RESTRICTIONS_ENABLED = false;

// Temporarily disable vehicle catching fire / burning mechanic (set true to re-enable)
export const VEHICLE_FIRE_ENABLED = false;

// Cumulative Level Checkpoint Gates along the 3 valley zones
export const CHECKPOINT_GATES = [
  {
    id: 'cp-level-1',
    level: 1,
    z: -410,
    requiredCleanNpcs: 1,
    nextLevelName: 'Seviye 2: Kayalık Yamaçlar',
    unlockNote: 'Yeni Tehdit: Enfekte Köpekler!',
  },
  {
    id: 'cp-level-2',
    level: 2,
    z: -810,
    requiredCleanNpcs: 2,
    nextLevelName: 'Seviye 3: Sürü Geçidi',
    unlockNote: 'Yeni Tehdit: Alev Püskürten Zombiler!',
  },
];

export const FINAL_GOAL_REQUIRED_NPCS = 3;

export const HORDE = {
  START_Z: 48,                  // Pursuing horde starts behind the player
  BASE_SPEED: 4.2,              // Gradually pressures player forward without feeling unfair
  SPEED_PER_PROGRESS: 2.8,
  MAX_CATCHUP_GAP: 115,         // Rubber-bands softly so horde stays a scenic threat
};

export const ZONES = [
  {
    id: 'pine-valley',
    name: 'Çamlı Vadi',
    subtitle: '2035 Kırsal Çıkış Yolu',
    fromZ: 20,
    toZ: -410,
    zombieSpeedMult: 0.92,
    skyColor: 0x9fc2e6,
    fogColor: 0xb6d0e6,
  },
  {
    id: 'rocky-slopes',
    name: 'Kayalık Yamaçlar',
    subtitle: 'Kamp Alanları & Sarp Geçit',
    fromZ: -410,
    toZ: -810,
    zombieSpeedMult: 1.05,
    skyColor: 0xa9bedc,
    fogColor: 0xc2cfe0,
  },
  {
    id: 'horde-pass',
    name: 'Sürü Geçidi',
    subtitle: 'Tahliye Tepesine Son Tırmanış',
    fromZ: -810,
    toZ: -1250,
    zombieSpeedMult: 1.18,
    skyColor: 0xcca892,
    fogColor: 0xd4bca8,
  },
];

// 9 handcrafted shelter anchor slots across the 3 levels (3 per level!)
// Actual NPC names, roles, buffs, honesty/lies, and infection states are randomized each run by npcGenerator.js!
export const ENCOUNTERS = [
  // --- LEVEL 1: Çamlı Vadi (z: 0 .. -410) ---
  {
    id: 'slot-l1-a',
    level: 1,
    z: -148,
    sideOffset: 11.6,
    shelterType: 'tree',
    name: 'Kurtulan',
    role: 'Tamirci',
    roleIcon: 'mechanic',
    coatColor: 0xe67e22,
    hatColor: 0x3b82f6,
    seatsNeeded: 1,
    perk: 'mechanic',
    perkLabel: 'Tamir hızın %65 artar & gövde yavaşça toparlar',
    shoutText: 'HEY! AĞAÇTAYIM, DUR VE BENİ DİNLE!',
    story: 'Enfekteler peşime takılınca bu ağaca tırmandım!',
    choices: [],
  },
  {
    id: 'slot-l1-b',
    level: 1,
    z: -258,
    sideOffset: 12.2,
    shelterType: 'cabin',
    name: 'Kurtulan',
    role: 'Doktor',
    roleIcon: 'medic',
    coatColor: 0xf1f5f9,
    hatColor: 0x10b981,
    seatsNeeded: 1,
    perk: 'doctor',
    perkLabel: 'Can barın yavaş yavaş dolmaya başlar',
    shoutText: 'BURADAYIM! KULÜBEDEYİM, YARDIM ET!',
    story: 'Bu orman kulübesine sığındım, kapı daha fazla dayanmaz.',
    choices: [],
  },
  {
    id: 'slot-l1-c',
    level: 1,
    z: -365,
    sideOffset: -12.6,
    shelterType: 'shed',
    name: 'Kurtulan',
    role: 'Aşçı',
    roleIcon: 'chef',
    coatColor: 0xfef3c7,
    hatColor: 0xd97706,
    seatsNeeded: 1,
    perk: 'chef',
    perkLabel: 'Yemek takviyesiyle staminan çok daha hızlı dolar',
    shoutText: 'TRAFO KULÜBESİNDEYİM! SESİMİ DUYUYOR MUSUN?!',
    story: 'Erzak çantamla bu kulübeye kapandım, yolun başındayız beni de al!',
    choices: [],
  },
  // --- LEVEL 2: Kayalık Yamaçlar (z: -410 .. -810) ---
  {
    id: 'slot-l2-a',
    level: 2,
    z: -548,
    sideOffset: 13.0,
    shelterType: 'cave',
    name: 'Kurtulan',
    role: 'İtfaiyeci',
    roleIcon: 'firefighter',
    coatColor: 0xb91c1c,
    hatColor: 0xfacc15,
    seatsNeeded: 1,
    perk: 'firefighter',
    perkLabel: 'Araç yandığında söndürme hızın %75 artar',
    shoutText: 'MAĞARA AĞZINDAYIM! YAKLAŞ!',
    story: 'Kaya kovuğuna saklandım, köpek zombiler etrafı sardı!',
    choices: [],
  },
  {
    id: 'slot-l2-b',
    level: 2,
    z: -640,
    sideOffset: -12.4,
    shelterType: 'watchtower',
    name: 'Kurtulan',
    role: 'Doktor',
    roleIcon: 'medic',
    coatColor: 0xf1f5f9,
    hatColor: 0x10b981,
    seatsNeeded: 1,
    perk: 'doctor',
    perkLabel: 'Can barın yavaş yavaş dolmaya başlar',
    shoutText: 'YUKARI BAK! GÖZETLEME KULESİNDEYİM!',
    story: 'Kırmızı bezi görüp durduğuna sevindim, aşağısı kaynıyor!',
    choices: [],
  },
  {
    id: 'slot-l2-c',
    level: 2,
    z: -742,
    sideOffset: -12.6,
    shelterType: 'cabin',
    name: 'Kurtulan',
    role: 'Tamirci',
    roleIcon: 'mechanic',
    coatColor: 0xe67e22,
    hatColor: 0x3b82f6,
    seatsNeeded: 1,
    perk: 'mechanic',
    perkLabel: 'Tamir hızın %65 artar & gövde yavaşça toparlar',
    shoutText: 'KULÜBENİN ÖNÜNDEYİM! DUR KAPTAN!',
    story: 'Yedek aletlerimle burada mahsur kaldım, ekibine katılabilirim.',
    choices: [],
  },
  // --- LEVEL 3: Sürü Geçidi (z: -810 .. -1160) ---
  {
    id: 'slot-l3-a',
    level: 3,
    z: -885,
    sideOffset: -12.2,
    shelterType: 'shed',
    name: 'Kurtulan',
    role: 'İtfaiyeci',
    roleIcon: 'firefighter',
    coatColor: 0xb91c1c,
    hatColor: 0xfacc15,
    seatsNeeded: 1,
    perk: 'firefighter',
    perkLabel: 'Araç yandığında söndürme hızın %75 artar',
    shoutText: 'BURADAYIM! ALEV ZOMBİLERİ ÇOK YAKIN!',
    story: 'Sürü Geçidi\'nde alev püskürtenler yüzünden buraya sığındım!',
    choices: [],
  },
  {
    id: 'slot-l3-b',
    level: 3,
    z: -998,
    sideOffset: -12.4,
    shelterType: 'tree',
    name: 'Kurtulan',
    role: 'Aşçı',
    roleIcon: 'chef',
    coatColor: 0xfef3c7,
    hatColor: 0xd97706,
    seatsNeeded: 1,
    perk: 'chef',
    perkLabel: 'Yemek takviyesiyle staminan çok daha hızlı dolar',
    shoutText: 'AĞAÇ DALINDAYIM! YANIMDA SICAK ERZAK VAR!',
    story: 'Tahliye Tepesi\'ne az kaldı, beni de arabaya al!',
    choices: [],
  },
  {
    id: 'slot-l3-c',
    level: 3,
    z: -1085,
    sideOffset: 12.2,
    shelterType: 'barricade_cabin',
    name: 'Kurtulan',
    role: 'Doktor',
    roleIcon: 'medic',
    coatColor: 0xf1f5f9,
    hatColor: 0x10b981,
    seatsNeeded: 1,
    perk: 'doctor',
    perkLabel: 'Can barın yavaş yavaş dolmaya başlar',
    shoutText: 'BARİKATIN ARKASINDAYIM! SON ŞANSIMIZ!',
    story: 'Tahliye kapısı hemen ileride, kütüklerin arkasında sıkıştım!',
    choices: [],
  },
];

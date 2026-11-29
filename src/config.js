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
  },
  {
    id: 'monsterWheels',
    name: 'Dev Arazi Tekerlekleri',
    icon: 'wheel',
    desc: 'Yükseltilmiş süspansiyon ve dev lastikler. Çamurda +32% çekiş & engellerin üzerinden geçer.',
    badge: 'PROP GEÇİŞ',
  },
  {
    id: 'armoredDoors',
    name: 'Zırhlı Kapı & Vizör',
    icon: 'armor',
    desc: 'Cıvatalı yan zırh plakaları ve mazgallı ön cam vizörü. +40 Max Gövde & %35 darbe direnci.',
    badge: 'ZIRH +',
  },
  {
    id: 'roofFuelRack',
    name: 'Tavan Yakıt Rafı',
    icon: 'fuelRack',
    desc: 'Yedek yakıt bidonları, tavan sepeti ve LED bar. +35% Enerji kapasitesi & düşük tüketim.',
    badge: 'MENZİL +',
  },
  {
    id: 'dualExhaust',
    name: 'Nitro İçin Çift Egzoz',
    icon: 'exhaust',
    desc: 'Çift nitro egzoz çıkışı. +30% Nitro hız/ivme patlaması ve +35% Combo nitro kazancı.',
    badge: 'NİTRO +',
  },
  {
    id: 'roofLightBar',
    name: 'Tepe Projektör Barı',
    icon: 'lightbar',
    desc: '4\'lü LED tavan projektörü ve güçlü ön ışık huzmesi.',
    badge: 'IŞIK +',
  },
  {
    id: 'policeBeacon',
    name: 'Çakar Tepe Lambası',
    icon: 'beacon',
    desc: 'Kırmızı-mavi acil çakar lambası; siren kornası ve +20 ek gövde zırhı sağlar.',
    badge: 'ÇAKAR +',
  },
  {
    id: 'rearRollCage',
    name: 'Arka Kafes & Stepne',
    icon: 'cage',
    desc: 'Tüp koruma kafesi ve yedek arazi lastiği. +25 Max Gövde ve arka darbe koruması.',
    badge: 'KAFES +',
  },
  {
    id: 'frontWinch',
    name: 'Ön Vinç & Koruma Demiri',
    icon: 'winch',
    desc: 'Ağır ön koruma demiri ve vinç. +15% kalkış ivmesi ve önden darbe koruması.',
    badge: 'VİNÇ +',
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
};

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

// 6 handcrafted dilemma encounters placed in realistic hiding shelters along the valley
export const ENCOUNTERS = [
  {
    id: 'mechanic-kerem',
    z: -175,
    sideOffset: 11.4,
    name: 'Mekanik Kerem',
    voiceGender: 'male',
    role: 'Tamirci',
    roleIcon: 'mechanic',
    seatsNeeded: 1,
    coatColor: 0xe67e22,
    hatColor: 0x3b82f6,
    perk: 'mechanic',
    perkLabel: 'Araç yolda yavaşça onarılır (+1.8/sn)',
    shelterType: 'tree',
    shoutText: 'HEY! AĞAÇTAYIM, İNEMİYORUM!',
    story:
      'Kargo dronum arızalanınca enfekteler peşime takıldı, canımı zor kurtarıp bu ağaca tırmandım! Aşağıdakileri dağıtıp beni alırsan kamyonetini yolda sürekli onarırım. Yoksa hiç değilse aşağıda düşen alet çantamı götür.',
    choices: [
      {
        id: 'rescue',
        label: 'Kerem\'i Ağaçtan İndirip Kasaya Al',
        badge: 'KURTAR',
        tone: 'good',
        summary: '+1 Yolcu / Pasif araç tamiri / +15 İtibar',
        effects: { rescue: true, rep: 15, hull: 15 },
      },
      {
        id: 'salvage',
        label: 'Aşağıdaki Alet Çantasını Alıp Uzaklaş',
        badge: 'MALZEME',
        tone: 'warn',
        summary: '+2 Tamir Kiti / +1 Enerji / -10 İtibar',
        effects: { scrap: 2, batteryCells: 1, rep: -10 },
      },
      {
        id: 'leave',
        label: 'Sürü Geliyor, Devam Et',
        badge: 'TERK ET',
        tone: 'bad',
        summary: 'Zaman kazan / Araç hafif kalır / -6 İtibar',
        effects: { rep: -6 },
      },
    ],
  },
  {
    id: 'medic-leyla',
    z: -365,
    sideOffset: -12.6,
    name: 'Doktor Leyla',
    voiceGender: 'female',
    role: 'Sağlıkçı',
    roleIcon: 'medic',
    seatsNeeded: 1,
    coatColor: 0xf1f5f9,
    hatColor: 0x10b981,
    perk: 'medic',
    perkLabel: 'Sürücü canı & kondisyonu hızlı yenilenir',
    shelterType: 'cabin',
    shoutText: 'BURADAYIM! KULÜBENİN İÇİNDEYİM!',
    story:
      'Motor sesini duyunca camdaki tahtaların arasından baktım! Bu eski orman kulübesine sığındım ama kapı barikatı daha fazla dayanmaz. Beni alabilir misin? Yerin yoksa bir enerji hücresi bırak, telsizle yardım çağırayım.',
    choices: [
      {
        id: 'rescue',
        label: 'Doktor Leyla\'yı Kulübeden Al',
        badge: 'KURTAR',
        tone: 'good',
        summary: '+1 Yolcu / Can +35 ve pasif iyileşme / +20 İtibar',
        effects: { rescue: true, rep: 20, health: 35 },
      },
      {
        id: 'share',
        label: 'Enerji Bırak & Revir Çantasını Al',
        badge: 'TAKAS',
        tone: 'warn',
        requires: { batteryCells: 1 },
        summary: '-1 Enerji Hücresi / +2 Medkit / +12 İtibar',
        effects: { batteryCells: -1, medkits: 2, rep: 12 },
      },
      {
        id: 'leave',
        label: 'Kapıyı Açma, Yola Devam Et',
        badge: 'TERK ET',
        tone: 'bad',
        summary: 'Hızını koru / -14 İtibar',
        effects: { rep: -14 },
      },
    ],
  },
  {
    id: 'twins-camp',
    z: -555,
    sideOffset: 13.4,
    name: 'Can & Ece',
    voiceGender: 'both',
    role: 'Kampçı İkizler',
    roleIcon: 'twins',
    seatsNeeded: 2,
    coatColor: 0xec4899,
    hatColor: 0xfacc15,
    perk: 'morale',
    perkLabel: 'Sonik korna %25 daha hızlı dolar',
    shelterType: 'cave',
    shoutText: 'MAĞARADAYIZ! YARDIM EDİN!',
    story:
      'Far ışığını görünce mağaranın içinden seslendik! Çadırlarımızı bırakıp bu kaya kovuğuna saklandık, ikimiz ayrılamayız. Kamyonet kasasında iki kişilik yer ağır gelebilir ama yanımızda yedek pil var.',
    choices: [
      {
        id: 'rescue',
        label: 'İkisini de Mağaradan Çıkar (2 Koltuk)',
        badge: 'KURTAR',
        tone: 'good',
        summary: '+2 Yolcu / +1 Enerji / +30 İtibar (Araç ağırlaşır)',
        effects: { rescue: true, batteryCells: 1, rep: 30 },
      },
      {
        id: 'aid',
        label: 'Malzeme Bırak & Mağara Önünü Temizle',
        badge: 'YARDIM',
        tone: 'warn',
        requires: { scrap: 1 },
        summary: '-1 Tamir Kiti / Çevredeki zombiler dağılır / +14 İtibar',
        effects: { scrap: -1, rep: 14, pulse: true },
      },
      {
        id: 'leave',
        label: 'Mağaraya Girme, Uzaklaş',
        badge: 'TERK ET',
        tone: 'bad',
        summary: 'Araç hafif kalır / -20 İtibar',
        effects: { rep: -20 },
      },
    ],
  },
  {
    id: 'scout-demir',
    z: -740,
    sideOffset: -12.6,
    name: 'İzci Demir',
    voiceGender: 'male',
    role: 'Keşifçi',
    roleIcon: 'scout',
    seatsNeeded: 1,
    coatColor: 0x16a34a,
    hatColor: 0x854d0e,
    perk: 'scout',
    perkLabel: 'Radar menzili %55 artar',
    shelterType: 'watchtower',
    shoutText: 'YUKARI BAK! GÖZETLEME KULESİNDEYİM!',
    story:
      'İki saattir şu ahşap yangın kulesinde mahsur kaldım, aşağısı kaynıyor! Kırmızı bezi görüp durduğuna sevindim. Beni alırsan vadi radarını güçlendiririm; istemezsen yukarıdan yedek pilleri atayım.',
    choices: [
      {
        id: 'rescue',
        label: 'İzci Demir\'i Kuleden Al',
        badge: 'KURTAR',
        tone: 'good',
        summary: '+1 Yolcu / Gelişmiş Radar / +18 İtibar',
        effects: { rescue: true, rep: 18 },
      },
      {
        id: 'trade',
        label: 'Attığı Pilleri Al & Yola Devam Et',
        badge: 'MALZEME',
        tone: 'warn',
        summary: '+2 Enerji Hücresi / +4 İtibar',
        effects: { batteryCells: 2, rep: 4 },
      },
      {
        id: 'leave',
        label: 'Vakit Yok, Devam',
        badge: 'TERK ET',
        tone: 'bad',
        summary: 'Zaman kaybetme / -10 İtibar',
        effects: { rep: -10 },
      },
    ],
  },
  {
    id: 'engineer-selin',
    z: -920,
    sideOffset: 12.6,
    name: 'Mühendis Selin',
    voiceGender: 'female',
    role: 'Enerji Uzmanı',
    roleIcon: 'engineer',
    seatsNeeded: 1,
    coatColor: 0x06b6d4,
    hatColor: 0xf59e0b,
    perk: 'engineer',
    perkLabel: 'EV Batarya tüketimi %30 azalır',
    shelterType: 'shed',
    shoutText: 'TRAFO KULÜBESİNDEYİM! SESİMİ DUYUYOR MUSUN?!',
    story:
      'Güneş röle kulübesinin kapısını kasalarla barikatladım! Elektrikli pickup\'ını görünce umutlandım — beni alırsan batarya yönetimini optimize ederim. Ya da kulübenin aküsünden direkt tam şarj çekebilirsin, ama burası karanlığa gömülür.',
    choices: [
      {
        id: 'rescue',
        label: 'Mühendis Selin\'i Kulübeden Kurtar',
        badge: 'KURTAR',
        tone: 'good',
        summary: '+1 Yolcu / -%30 batarya tüketimi / +22 İtibar',
        effects: { rescue: true, rep: 22, battery: 20 },
      },
      {
        id: 'drain',
        label: 'Trafo Aküsünden %100 Şarj Çek',
        badge: 'ŞARJ',
        tone: 'warn',
        summary: 'Batarya %100 dolar / +1 Enerji / -14 İtibar',
        effects: { battery: 100, batteryCells: 1, rep: -14 },
      },
      {
        id: 'leave',
        label: 'Riske Girme, Geç',
        badge: 'TERK ET',
        tone: 'bad',
        summary: 'Hemen uzaklaş / -10 İtibar',
        effects: { rep: -10 },
      },
    ],
  },
  {
    id: 'ranger-hasan',
    z: -1055,
    sideOffset: -12.0,
    name: 'Bekçi Hasan & Pamuk',
    voiceGender: 'male',
    role: 'Orman Bekçisi',
    roleIcon: 'ranger',
    seatsNeeded: 1,
    coatColor: 0x92400e,
    hatColor: 0x4d7c0f,
    perk: 'guardian',
    perkLabel: 'Tahliye Kapısında ekstra güven puanı',
    shelterType: 'barricade_cabin',
    shoutText: 'BARİKATIN ARKASINDAYIZ! PAMUK BURADA!',
    story:
      'Tahliye Tepesi hemen ileride evlat! Köpeğim Pamuk\'la kütük barikatın arkasına saklandık, dışarı çıkamıyoruz. Kasan doluysa bile sıkışırız... Ya da korna ve ilk yardım bırak, arkandan koşalım!',
    choices: [
      {
        id: 'rescue',
        label: 'Hasan & Pamuk\'u Kasaya Al',
        badge: 'KAHRAMAN',
        tone: 'good',
        summary: '+1 Yolcu / Büyük Kahramanlık / +35 İtibar',
        effects: { rescue: true, rep: 35 },
      },
      {
        id: 'escort',
        label: 'Korna & Medkit ile Yolu Aç',
        badge: 'DESTEK',
        tone: 'warn',
        requires: { medkits: 1 },
        summary: '-1 Medkit / Zombiler savrulur / +18 İtibar',
        effects: { medkits: -1, rep: 18, pulse: true },
      },
      {
        id: 'leave',
        label: 'Sürü Çok Yakın, Kampa Bas',
        badge: 'TERK ET',
        tone: 'bad',
        summary: 'Hemen güvenli bölgeye gir / -25 İtibar',
        effects: { rep: -25 },
      },
    ],
  },
];

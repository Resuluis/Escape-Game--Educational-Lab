// Core balance & scenario configuration for "Vadi Kaçışı 2035"

export const WORLD = {
  LENGTH: 1220,          // Total valley length along -Z
  GOAL_Z: -1160,         // Safe Outpost (Tahliye Tepesi) location
  START_Z: -10,
  ROAD_HALF_WIDTH: 4.8,  // Narrow organic rural forest trail (patika)
  VALLEY_HALF_WIDTH: 66, // Playable valley floor before steep cliff walls
  MAX_X_OFFSET: 50,      // Hard clamp offset from trail center
};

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
};

export const PLAYER = {
  // Yürüme: sıradan zombilerden (4.2–4.5) kaçar ama runner'lardan (6.4+) kaçamaz → koşu bir karar olur
  WALK_SPEED: 6.0,
  SPRINT_SPEED: 11.4,
  MAX_HEALTH: 100,
  MAX_STAMINA: 100,
  STAMINA_DRAIN: 24,
  STAMINA_REGEN: 19,
  SHOVE_COOLDOWN: 2.4,
  SHOVE_RADIUS: 4.6,
  ENTER_EXIT_RADIUS: 5.2,
  LOOT_RADIUS: 3.6,

  // ---------------------------------------------------------------------------
  // YAYA HAREKET MEKANİKLERİ
  // Tüm hız değiştiriciler src/systems/speedModifiers.js içindeki ortak yığında
  // çarpılarak birleşir (koşu × zemin × yorgunluk × can). Her biri USE_* ile kapatılabilir.
  // ---------------------------------------------------------------------------

  // Ivme: anında başla-dur yerine yumuşak hızlanma
  USE_INERTIA: true,
  ACCEL: 30,                    // m/s² — hedef hıza ulaşma ivmesi
  DECEL: 38,                    // m/s² — tuş bırakınca durma ivmesi

  // Stamina (yüzde bazlı: 0–100). STAMINA_DRAIN / STAMINA_REGEN yukarıda (puan/sn).
  USE_EXHAUSTION: true,         // %0'a düşünce koşu kilitlenir
  SPRINT_RESUME_STAMINA: 35,    // Kilit açılması için gereken stamina eşiği (%)
  EXHAUST_SPEED_MULT: 0.8,      // Yorgunken yürüme hız çarpanı
  STAMINA_REGEN_IDLE_MULT: 1.35, // Dururken yenilenme yürürkenkinden bu kadar hızlı

  // Zemin / arazi: yol dışı, çamur-bataklık, yüksek ot, kayalık
  USE_TERRAIN: true,
  OFFROAD_SPEED_MULT: 0.88,     // Patikadan çıkınca (çim / toprak)
  MUD_SPEED_MULT: 0.55,         // Tam çamur / bataklıkta
  TALLGRASS_SPEED_MULT: 0.72,   // Yüksek otun içinde
  ROCKY_SPEED_MULT: 0.85,       // Kayalıkta
  MUD_STAMINA_MULT: 1.25,       // Çamurda koşarken stamina tüketim çarpanı
  ROCKY_STAMINA_MULT: 1.4,      // Kayalıkta koşarken stamina tüketim çarpanı

  // Hasara bağlı hareket cezası: can oranı HEALTH_PENALTY_START altına inince
  // hız doğrusal olarak düşer; can 0'a yaklaşırken HEALTH_MIN_SPEED_MULT'a iner.
  USE_HEALTH_PENALTY: true,
  HEALTH_PENALTY_START: 0.7,    // Can %70'in altına inince ceza başlar
  HEALTH_MIN_SPEED_MULT: 0.6,   // Can ~%0'dayken hız çarpanı
};

// -----------------------------------------------------------------------------
// GİZLİLİK: ses, görüş, taunt ve iz kaybettirme
// Zombi bir oyuncuyu ya GÖRÜR (görüş konisi + engel kontrolü) ya da DUYAR
// (oyuncunun o anki gürültü yarıçapı). İkisi de yoksa LOSE_TRACK_TIME sonra
// takibi bırakır, son görülen yere gidip arar ve vazgeçer.
// -----------------------------------------------------------------------------
export const STEALTH = {
  NOISE_SPRINT: 22,             // Koşarken gürültü yarıçapı (m)
  NOISE_WALK: 11,               // Yürürken
  NOISE_IDLE: 5,                // Yeni durduysan (nefes, adım sesi)
  SILENCE_DELAY: 2.0,           // Bu kadar saniye hareketsiz kalınca SESSİZ (gürültü = 0)

  SIGHT_RANGE: 13,              // Görüş menzili (m)
  SIGHT_FOV_DEG: 110,           // Görüş konisi açısı (derece)
  SIGHT_CLOSE: 2.6,             // Bu mesafenin içindeki oyuncu her yönden fark edilir
  SIGHT_BLOCKED_BY_COVER: true, // Ağaç / kaya / kulübe görüşü keser

  LOSE_TRACK_TIME: 1.4,         // Algı bittikten sonra takibe devam etme süresi (sn)
  SEARCH_TIME: 3.5,             // Son görülen noktada arama süresi (sn)
  SEARCH_SPEED_MULT: 0.7,       // Arama / sese yönelme yürüyüş hızı çarpanı

  TAUNT_RADIUS: 28,             // Taunt'un ulaştığı mesafe (m)
  TAUNT_COOLDOWN: 6,            // Taunt bekleme süresi (sn)
  TAUNT_AGGRO_TIME: 5,          // Taunt duyan zombi bu süre boyunca oyuncuyu "bilir"
};

// -----------------------------------------------------------------------------
// ŞİŞE: boş alana atılırsa ses tuzağı, zombiye isabet ederse sersemletme
// -----------------------------------------------------------------------------
export const BOTTLE = {
  START_COUNT: 3,               // Başlangıçta envanterdeki şişe
  COOLDOWN: 0.8,                // Atışlar arası bekleme (sn)
  MIN_RANGE: 3,
  MAX_RANGE: 20,                // Fırlatma menzili (m)
  DEFAULT_RANGE: 12,            // Fare ile nişan yoksa ileri atış mesafesi
  FLIGHT_SPEED: 17,             // Yatay uçuş hızı (m/s) → uçuş süresi = mesafe / hız
  ARC_HEIGHT: 3.0,              // Yay tepesi yüksekliği (m)
  HIT_RADIUS: 0.55,             // Şişe + zombi yarıçapı ile isabet kontrolü
  HIT_MAX_HEIGHT: 2.2,          // Bu yüksekliğin altındaysa zombiye çarpabilir

  NOISE_RADIUS: 16,             // Kırıldığı yerde oluşan ses alanı (m)
  LURE_LINGER: 3.5,             // Zombiler ses noktasında bu kadar oyalanır (sn)
  STUN_DURATION: 3.0,           // İsabet eden zombinin sersemleme süresi (sn)
  HIT_NOISE_RADIUS: 6,          // İsabette çıkan (küçük) ses
};

// -----------------------------------------------------------------------------
// ATEŞ ÇEMBERİ: zombilerin giremediği güvenli bölge
// -----------------------------------------------------------------------------
export const FIRE_RING = {
  RADIUS: 4.6,                  // Çember yarıçapı (m)
  EDGE_BUFFER: 0.35,            // Zombiler sınırdan bu kadar uzakta durur
  DURATION: 18,                 // Oyuncunun yaktığı çemberin ömrü (sn). 0 = kalıcı
  COOLDOWN: 20,                 // Yeni çember yakma bekleme süresi (sn)
  CHARGES: 2,                   // Yakılabilecek çember sayısı
  MAX_ACTIVE: 2,                // Aynı anda en fazla aktif çember

  WAIT_AT_EDGE_TIME: 3.5,       // Hedef çemberdeyse sınırda bekleme süresi (sn)
  PATROL_DISTANCE: 2.2,         // Devriye: sınırın bu kadar dışında dolaşır
  PATROL_SPEED_MULT: 0.45,      // Devriye hız çarpanı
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

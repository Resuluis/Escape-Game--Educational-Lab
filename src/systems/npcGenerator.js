// Procedural NPC Generator for "Vadi Kaçışı 2035"
// Expands name library (36+ unique names, non-repeating across runs),
// randomizes true roles, buff-lies, secret infections, temperaments, and reputation gates.

const MALE_NAMES = [
  'Kerem', 'Emir', 'Bora', 'Kaan', 'Arda', 'Ozan', 'Yiğit', 'Mert', 'Uğur',
  'Serkan', 'Taner', 'Tarık', 'Doruk', 'Sinan', 'Hakan', 'Alper', 'Tolga', 'Cem',
];

const FEMALE_NAMES = [
  'Leyla', 'Selin', 'Defne', 'Zeynep', 'Ece', 'Nehir', 'Aslı', 'Melis', 'İrem',
  'Derya', 'Deniz', 'Ceren', 'Naz', 'Seda', 'Bilge', 'Pınar', 'Gül', 'Ada',
];

const SURNAMES = [
  'Kaya', 'Demir', 'Yılmaz', 'Çelik', 'Aksoy', 'Şahin', 'Arslan', 'Koç',
  'Aydın', 'Öztürk', 'Güneş', 'Yıldız', 'Bozkurt', 'Turan', 'Kurt', 'Karahan',
  'Erdoğan', 'Polat', 'Sarı', 'Keskin', 'Ünal', 'Taş', 'Doğan', 'Vural',
];

const SKIN_TONES = [0xfbe0c8, 0xf4c7a1, 0xe5b182, 0xd49a6a, 0xb67a4e, 0x8c5938];
const HAIR_COLORS = [0x1c1917, 0x3b2618, 0x6b4423, 0xb47b3a, 0x8a3b1f, 0x9ca3af];
const PANTS_COLORS = [0x334155, 0x1e293b, 0x3f4f3c, 0x4b3f33, 0x2c3e50, 0x44403c];
const FEMALE_HAIR_STYLES = ['ponytail', 'bob', 'twin_braids', 'curly_puff', 'bun'];
const MALE_HAIR_STYLES = ['short_crop', 'side_sweep', 'curly_top', 'buzz', 'bald'];
const MALE_FACIAL_HAIR = ['none', 'none', 'stubble', 'moustache', 'goatee', 'full_beard'];

const BODY_BUILDS = [
  { id: 'slim', label: 'Uzun & İnce', scaleY: 1.05, scaleXZ: 0.91, torsoW: 0.92 },
  { id: 'athletic', label: 'Atletik', scaleY: 1.0, scaleXZ: 1.0, torsoW: 1.0 },
  { id: 'broad', label: 'Geniş Omuzlu', scaleY: 1.03, scaleXZ: 1.11, torsoW: 1.15 },
  { id: 'compact', label: 'Kısa & Dinç', scaleY: 0.93, scaleXZ: 1.02, torsoW: 1.04 },
];

const ROLE_COAT_VARIANTS = {
  medic: [0xf1f5f9, 0xe2f1ee, 0xdbeafe, 0xf3f4f6],
  mechanic: [0xe67e22, 0xd97706, 0xc2410c, 0xca8a04],
  chef: [0xfef3c7, 0xfdf2e9, 0xecfdf5, 0xfef9c3],
  firefighter: [0xb91c1c, 0x991b1b, 0x7f1d1d, 0x334155],
  helper: [0x15803d, 0x166534, 0x0f766e, 0x3f6212],
};

export function generateNpcPhenotype(gender = 'male', roleKey = 'mechanic', seedIdx = 0) {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const skinHex = SKIN_TONES[(seedIdx + Math.floor(Math.random() * SKIN_TONES.length)) % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[(seedIdx * 2 + Math.floor(Math.random() * HAIR_COLORS.length)) % HAIR_COLORS.length];
  const hairStyle = gender === 'female' ? pick(FEMALE_HAIR_STYLES) : pick(MALE_HAIR_STYLES);
  const facialHair = gender === 'male' ? pick(MALE_FACIAL_HAIR) : 'none';
  const build = BODY_BUILDS[(seedIdx + Math.floor(Math.random() * BODY_BUILDS.length)) % BODY_BUILDS.length];
  const pantsHex = pick(PANTS_COLORS);
  const coatPool = ROLE_COAT_VARIANTS[roleKey];
  const coatHex = coatPool ? pick(coatPool) : null;

  return {
    gender,
    skinHex,
    hairColor,
    hairStyle,
    facialHair,
    build,
    pantsHex,
    coatHex,
    hasGlasses: Math.random() < 0.28,
    hasScar: Math.random() < 0.22,
    browTilt: (Math.random() - 0.5) * 0.16,
  };
}

export const ROLE_DEFS = {
  doctor: {
    id: 'doctor',
    label: 'Doktor',
    roleIcon: 'medic',
    roleKey: 'medic',
    perk: 'doctor',
    perkLabel: 'Can barın yavaş yavaş dolmaya başlar (+2.4/sn)',
    coatColor: 0xf1f5f9,
    hatColor: 0x10b981,
    trueSkillQ: '“Madem doktorsun, ağır kanamada turnike nereye uygulanır?”',
    trueSkillA: '“Yaranın kalbe yakın üst tarafına, eklem üstüne sıkıca sarılır ve saati not edilir. Revir çantam yanımda.”',
    fakeSkillA: '“Şey... direkt yaranın üstüne bant yapıştırıp biraz kolonya dökeriz, geçer herhalde?”',
    storyLine: 'Acil servis tahliyesinde konvoydan koptum; tıbbi çantamla buraya sığındım. Beni alırsan yolda yaralarını sürekli iyileştiririm.',
  },
  mechanic: {
    id: 'mechanic',
    label: 'Tamirci',
    roleIcon: 'mechanic',
    roleKey: 'mechanic',
    perk: 'mechanic',
    perkLabel: 'Tamir hızın %65 artar & gövde yavaşça onarılır',
    coatColor: 0xe67e22,
    hatColor: 0x3b82f6,
    trueSkillQ: '“Madem tamircisin, gevşeyen bijon somunu hangi sırayla sıkılır?”',
    trueSkillA: '“Karşılıklı çapraz yıldız düzeniyle sıkılır ki jant eğilmesin! Bijon anahtarınla yarı sürede iş bitiririz.”',
    fakeSkillA: '“Önce hepsini elinle çevirip biraz yağ sürersin, sonra teker kendiliğinden oturur ya!”',
    storyLine: 'Kargo dronum bozulunca enfekteler sardı. Beni alırsan araç tamirini yarı sürede bitirir, gövdeyi de yolda toparlarım.',
  },
  chef: {
    id: 'chef',
    label: 'Aşçı',
    roleIcon: 'chef',
    roleKey: 'chef',
    perk: 'chef',
    perkLabel: 'Yemek takviyesiyle staminan %85 daha hızlı dolar',
    coatColor: 0xfef3c7,
    hatColor: 0xd97706,
    trueSkillQ: '“Madem aşçısın, yolda enerjisi biten sürücüye en hızlı hangi erzakı verirsin?”',
    trueSkillA: '“Kavrulmuş yulaf, hurma ve elektrolitli sıcak çorba karışımı — 2 dakikada kondisyonu toplar. Çantamda hazır!”',
    fakeSkillA: '“Valla kuru ekmekle bol tuzlu su içeriz, miden dolsun yeter işte ne fark eder?”',
    storyLine: 'Kamp mutfağından yüksek kalorili erzakları toplayıp kaçtım. Beni alırsan sıcak öğünlerle nefesin hiç kesilmez!',
  },
  firefighter: {
    id: 'firefighter',
    label: 'İtfaiyeci',
    roleIcon: 'firefighter',
    roleKey: 'firefighter',
    perk: 'firefighter',
    perkLabel: 'Araç yandığında söndürme hızın %75 artar & alev hasarı azalır',
    coatColor: 0xb91c1c,
    hatColor: 0xfacc15,
    trueSkillQ: '“Madem itfaiyecisin, yanan elektrikli araca söndürücü nasıl sıkılır?”',
    trueSkillA: '“Alevin ucuna değil doğrudan tabanına, rüzgârı arkana alarak süpürme hareketiyle! Tüpüm sırtımda, saniyeler içinde söndürürüz.”',
    fakeSkillA: '“Üstüne bolca su döküp kaputu açık bırakırsın, dumanı çıkınca kendi kendine söner!”',
    storyLine: 'Orman yangın ekibindeydim, alev püskürten zombiler çıkınca ekibim dağıldı. Aracın tutuşursa beni yanından ayırma!',
  },
};

export const ROLE_IDS = Object.keys(ROLE_DEFS);

export const TEMPERAMENTS = {
  disiplinli: {
    id: 'disiplinli',
    label: 'Disiplinli',
    clashesWith: 'fevri',
    motiveLine: '“Kurallı ve planlı hareket ederim. Panik yapan fevri tiplerle aynı arabada olmak istemem.”',
    clashComplaint: 'Arabadaki fevri tavırlı yolcuyla aynı kabine binmek istemiyorum!',
  },
  fevri: {
    id: 'fevri',
    label: 'Fevri',
    clashesWith: 'disiplinli',
    motiveLine: '“Hızlı karar verip basıp gitmekten yanayım! Sürekli emir veren disiplinli tipler beni boğar.”',
    clashComplaint: 'İçerideki aşırı kuralcı disiplinli tip bana karışacaksa binmem!',
  },
  titiz: {
    id: 'titiz',
    label: 'Titiz',
    clashesWith: 'gergin',
    motiveLine: '“Temiz ve soğukkanlı kalmalıyız. Sürekli panikleyen gergin insanlarla zor anlaşırım.”',
    clashComplaint: 'Arabadaki gergin yolcu hepimizi paniğe sokacak, onunla binmek istemiyorum!',
  },
  gergin: {
    id: 'gergin',
    label: 'Gergin',
    clashesWith: 'titiz',
    motiveLine: '“Açık konuşayım, sinirlerim biraz yıprandı. Her şeye laf eden titiz tiplerle geçinemem.”',
    clashComplaint: 'İçerideki fazla titiz yolcu üstüme gelecek gibi, onunla aynı araçta duramam!',
  },
};

const TEMP_IDS = Object.keys(TEMPERAMENTS);

const HEALTH_CLEAN_ANSWERS = [
  '“Bak, bileklerim ve boynum tertemiz. Nabzım biraz hızlı ama o da korkudan, ateşim yok.”',
  '“İşte ellerim, tek bir çizik bile yok. Sığınağa sürü gelmeden önce girdim.”',
  '“Gözlerime bak kaptan, tamamen ayığım. Sadece toz toprak içindeyim, ısırık yok.”',
];

const HEALTH_INFECTED_ANSWERS = [
  '“Ş-şey... kolumdaki sargı sadece ağaç dalı çiziği! Terliyorum çünkü hava çok sıcak, yaklaşma lütfen...”',
  '“Ateşim falan yok! Sadece biraz üşütüyorum... Öhö! Boynuma niye öyle bakıyorsun, normalim ben!”',
  '“Ellerim titriyor ama açlıktan! Şu morluk eski bir kaza... Hadi çabuk al beni içeri, sürü geliyor!”',
];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getRecentNames() {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('vadi_recent_npc_names') : null;
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRecentNames(names) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('vadi_recent_npc_names', JSON.stringify(names.slice(-18)));
    }
  } catch {
    // Ignore storage quota / SSR errors
  }
}

/**
 * Generates randomized, non-repeating NPC profiles for all 9 shelter slots (3 per level).
 * Guarantees at least 1-2 clean NPCs per level so cumulative checkpoints (1/2/3) are always solvable,
 * while mixing honest survivors, buff-bluffers, and secret infected deceivers!
 */
export function generateRunEncounters(baseSlots) {
  const recent = new Set(getRecentNames());
  const allPeople = [
    ...MALE_NAMES.map((n) => ({ first: n, gender: 'male' })),
    ...FEMALE_NAMES.map((n) => ({ first: n, gender: 'female' })),
  ];

  // Prioritize names NOT used in the previous run!
  const freshPool = shuffle(allPeople.filter((p) => !recent.has(p.first)));
  const fallbackPool = shuffle(allPeople.filter((p) => recent.has(p.first)));
  const namePool = [...freshPool, ...fallbackPool];
  const surnamePool = shuffle(SURNAMES);

  // Plan per-level honesty/deception mix (3 slots per level -> 1 clean, 1 clean/bluffer, 1 infected or bluffer)
  const levelDeceptionPlan = {
    1: shuffle(['clean', 'bluffer', 'infected']),
    2: shuffle(['clean', Math.random() < 0.55 ? 'bluffer' : 'clean', 'infected']),
    3: shuffle(['clean', 'bluffer', 'infected']),
  };
  const levelCursor = { 1: 0, 2: 0, 3: 0 };

  // Ensure all 4 roles appear early & evenly across the 9 shelters
  const roleDeck = [...shuffle(ROLE_IDS), ...shuffle(ROLE_IDS), ROLE_IDS[Math.floor(Math.random() * ROLE_IDS.length)]];
  const usedFirstNames = [];

  const generated = baseSlots.map((slot, idx) => {
    const person = namePool[idx % namePool.length];
    const surname = surnamePool[idx % surnamePool.length];
    usedFirstNames.push(person.first);

    const lvl = slot.level || (idx < 3 ? 1 : idx < 6 ? 2 : 3);
    const kind = levelDeceptionPlan[lvl][levelCursor[lvl]++]; // 'clean' | 'bluffer' | 'infected'

    const claimedRoleId = roleDeck[idx % roleDeck.length];
    const claimedRole = ROLE_DEFS[claimedRoleId];

    let actualRoleId = claimedRoleId;
    if (kind === 'bluffer') {
      // Lies about their buff/role! Actually has a different weaker or amateur background
      const others = ROLE_IDS.filter((r) => r !== claimedRoleId);
      actualRoleId = Math.random() < 0.5 ? 'none' : others[Math.floor(Math.random() * others.length)];
    } else if (kind === 'infected') {
      actualRoleId = 'infected';
    }

    const tempId = TEMP_IDS[(idx + Math.floor(Math.random() * TEMP_IDS.length)) % TEMP_IDS.length];
    const temperament = TEMPERAMENTS[tempId];

    // Reputation threshold scales sensibly by level (start rep is 50)
    const minRep =
      lvl === 1
        ? idx === 0
          ? 28
          : 38 + Math.floor(Math.random() * 10)
        : lvl === 2
          ? 48 + Math.floor(Math.random() * 14)
          : 56 + Math.floor(Math.random() * 16);

    const isInfected = kind === 'infected';
    const liesAboutBuff = kind === 'bluffer' || isInfected;

    const fullName = `${person.first} ${surname}`;
    const npcId = `npc_${lvl}_${idx}_${person.first.toLowerCase()}`;

    const healthAnswer = isInfected
      ? HEALTH_INFECTED_ANSWERS[idx % HEALTH_INFECTED_ANSWERS.length]
      : HEALTH_CLEAN_ANSWERS[idx % HEALTH_CLEAN_ANSWERS.length];

    const skillAnswer = liesAboutBuff ? claimedRole.fakeSkillA : claimedRole.trueSkillA;

    const motiveAnswer = isInfected
      ? `${temperament.motiveLine} (Gözlerini kaçırıp acele ettiriyor: “Çok soru sordun, kapıyı aç artık!”)`
      : kind === 'bluffer'
        ? `${temperament.motiveLine} (“Aslında tek istediğim buradan sağ çıkmak, ne iş olsa yaparım...”)`
        : `${temperament.motiveLine} (“İtibarın en az ${minRep} ise gözüm kapalı güvenirim.”)`;

    const shoutTemplates = [
      `HEY! BEN ${person.first.toUpperCase()}! ${claimedRole.label.toUpperCase()}YIM, DUR!`,
      `BURADAYIM! ${claimedRole.label.toUpperCase()} LAZIMSA BENİ AL!`,
      `YARDIM ET! SÜRÜ GELİYOR, KONUŞALIM!`,
    ];

    const actualPerk = actualRoleId === 'none' || actualRoleId === 'infected' ? null : ROLE_DEFS[actualRoleId].perk;
    const phenotype = generateNpcPhenotype(person.gender, claimedRole.roleKey, idx);
    const finalCoatColor = phenotype.coatHex || claimedRole.coatColor;

    return {
      ...slot,
      npcId,
      name: fullName,
      firstName: person.first,
      shortName: person.first,
      voiceGender: person.gender,
      voicePitch: person.gender === 'female' ? 490 + (idx % 4) * 32 : 300 + (idx % 4) * 28,
      phenotype,
      claimedRoleId,
      actualRoleId,
      role: claimedRole.label,
      claimedRole: claimedRole.label,
      roleIcon: claimedRole.roleIcon,
      roleKey: claimedRole.roleKey,
      coatColor: finalCoatColor,
      hatColor: claimedRole.hatColor,
      perk: actualPerk,
      actualPerk,
      claimedPerk: claimedRole.perk,
      claimedPerkLabel: claimedRole.perkLabel,
      actualPerkLabel:
        actualRoleId === 'none'
          ? 'Mesleği hakkında yalan söyledi (Pasif buff yok!)'
          : actualRoleId === 'infected'
            ? 'ENFEKTE! Yolda saldıracak!'
            : ROLE_DEFS[actualRoleId].perkLabel,
      truthKind: kind, // 'clean' | 'bluffer' | 'infected'
      isBluffer: kind === 'bluffer',
      isInfected,
      liesAboutBuff,
      temperament: temperament.id,
      temperamentLabel: temperament.label,
      clashesWith: temperament.clashesWith,
      clashComplaint: temperament.clashComplaint,
      minRep,
      seatsNeeded: 1,
      shoutText: shoutTemplates[idx % shoutTemplates.length],
      story: `${claimedRole.storyLine} Adım ${fullName}.`,
      inspectQuestions: [
        {
          id: 'health',
          label: '“Ellerini ve boynunu göster — ısırık ya da ateşin var mı?”',
          badge: 'SAĞLIK',
          reply: healthAnswer,
          suspicious: isInfected,
        },
        {
          id: 'skill',
          label: claimedRole.trueSkillQ,
          badge: 'UZMANLIK',
          reply: skillAnswer,
          suspicious: liesAboutBuff,
        },
        {
          id: 'motive',
          label: '“Nasıl bir insansın, ekiptekilerle anlaşabilir misin?”',
          badge: 'KARAKTER',
          reply: motiveAnswer,
          suspicious: false,
        },
      ],
    };
  });

  saveRecentNames(usedFirstNames);
  return generated;
}

/**
 * Acil Yedek Temiz Kurtulan üreticisi — enfekte ihanet yüzünden temiz NPC ölürse
 * oyuncunun checkpoint şartında kilitlenmesini (soft-lock) önler!
 */
export function createEmergencyBackupEncounter(level, z, sideOffset, existingNames = new Set()) {
  const allPeople = shuffle([
    ...MALE_NAMES.map((n) => ({ first: n, gender: 'male' })),
    ...FEMALE_NAMES.map((n) => ({ first: n, gender: 'female' })),
  ]);
  const person = allPeople.find((p) => !existingNames.has(p.first)) || allPeople[0];
  const surname = SURNAMES[Math.floor(Math.random() * SURNAMES.length)];
  const roleId = ROLE_IDS[Math.floor(Math.random() * ROLE_IDS.length)];
  const role = ROLE_DEFS[roleId];
  const tempId = TEMP_IDS[Math.floor(Math.random() * TEMP_IDS.length)];
  const temperament = TEMPERAMENTS[tempId];
  const phenotype = generateNpcPhenotype(person.gender, role.roleKey, Math.floor(Math.random() * 12));
  const fullName = `${person.first} ${surname}`;
  const npcId = `npc_backup_${Date.now()}_${person.first.toLowerCase()}`;

  return {
    id: `backup-${Date.now()}`,
    level,
    z,
    sideOffset,
    shelterType: 'shed',
    isEmergencyBackup: true,
    npcId,
    name: fullName,
    firstName: person.first,
    shortName: person.first,
    voiceGender: person.gender,
    voicePitch: person.gender === 'female' ? 515 : 335,
    phenotype,
    claimedRoleId: roleId,
    actualRoleId: roleId,
    role: role.label,
    claimedRole: role.label,
    roleIcon: role.roleIcon,
    roleKey: role.roleKey,
    coatColor: phenotype.coatHex || role.coatColor,
    hatColor: role.hatColor,
    perk: role.perk,
    actualPerk: role.perk,
    claimedPerk: role.perk,
    claimedPerkLabel: role.perkLabel,
    actualPerkLabel: role.perkLabel,
    truthKind: 'clean',
    isBluffer: false,
    isInfected: false,
    liesAboutBuff: false,
    temperament: temperament.id,
    temperamentLabel: temperament.label,
    clashesWith: temperament.clashesWith,
    clashComplaint: temperament.clashComplaint,
    minRep: 20,
    seatsNeeded: 1,
    shoutText: `ACİL SİNYAL! BEN ${person.first.toUpperCase()} — TEMİZİM, BENİ AL!`,
    story: `Telsiz çağrını duydum! ${role.storyLine} Adım ${fullName}, tamamen temizim.`,
    inspectQuestions: [
      {
        id: 'health',
        label: '“Ellerini ve boynunu göster — ısırık ya da ateşin var mı?”',
        badge: 'SAĞLIK',
        reply: HEALTH_CLEAN_ANSWERS[0],
        suspicious: false,
      },
      {
        id: 'skill',
        label: role.trueSkillQ,
        badge: 'UZMANLIK',
        reply: role.trueSkillA,
        suspicious: false,
      },
      {
        id: 'motive',
        label: '“Nasıl bir insansın, ekiptekilerle anlaşabilir misin?”',
        badge: 'KARAKTER',
        reply: `${temperament.motiveLine} (“Acil durumdayız, hemen yola çıkalım!”)`,
        suspicious: false,
      },
    ],
  };
}

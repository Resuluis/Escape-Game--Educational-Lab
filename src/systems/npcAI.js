// Dynamic Bounded NPC AI, Subtitle Engine, Crew Conflict & Trader Chat System
// Works seamlessly with procedurally generated NPCs (unlimited unique names, 4 scenario roles,
// temperaments, secret infections, buff lies, and Hurdacı Kaya Trader NPC).
import { CHECKPOINT_RESTRICTIONS_ENABLED } from '../config.js';

export const MOOD_META = {
  sakin: { label: 'SAKİN', tone: 'calm' },
  tetikte: { label: 'TETİKTE', tone: 'alert' },
  heyecanli: { label: 'HEYECANLI', tone: 'hyped' },
  gergin: { label: 'GERGİN', tone: 'tense' },
};

const ROLE_SUPPORT = {
  doctor: {
    label: 'Acil İlk Yardım (+24 Can & Tam Stamina)',
    desc: 'Doktor revir çantasından hızlı destek uygular (Koşu başına 1 kez).',
    reply: 'Nabzını topladım kaptan! Canın +24 doldu, nefesin açıldı.',
    effect: { health: 24, fullStamina: true },
  },
  mechanic: {
    label: 'Hızlı Şasi Takviyesi (+20 Araç Gövdesi)',
    desc: 'Tamirci gevşek bağlantıları sıkıp gövdeyi toparlar (Koşu başına 1 kez).',
    reply: 'Anahtarla iki somun sıktım, şasi +20 toparlandı! Devam et kaptan.',
    effect: { hull: 20 },
  },
  chef: {
    label: 'Sıcak Saha Öğünü (+Tam Stamina & +30% Nitro)',
    desc: 'Aşçı yüksek enerjili sıcak öğün ve yakıt takviyesi hazırlar (Koşu başına 1 kez).',
    reply: 'Sıcak çorba ve enerji barı hazır! Staminan %100 doldu, moral nitro +30%!',
    effect: { fullStamina: true, nitro: 30 },
  },
  firefighter: {
    label: 'Acil Köpük & Zırh Kontrolü (+Yangın Söndür & +15 Gövde)',
    desc: 'İtfaiyeci kabinden yangını anında bastırır ve kaportayı güçlendirir (Koşu başına 1 kez).',
    reply: 'Köpük tüpünü bastım! Alev varsa söndü, gövde +15 güçlendi!',
    effect: { extinguishFire: true, hull: 15 },
  },
  none: {
    label: 'Dürüst Destek (+1 Hurda Parça & +10 İtibar)',
    desc: 'Çantasındaki saklı hurdayı paylaşıp özür diler (Koşu başına 1 kez).',
    reply: 'Bak mesleğimde biraz abarttım ama işe yaramak istiyorum — şu Hurda Parçayı al (+1 Hurda)!',
    effect: { parts: 1, rep: 10 },
  },
};

export class NpcAISystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.profiles = new Map();
    this.states = new Map();
    this.traderState = {
      mood: 'sakin',
      trust: 50,
      discountAvailable: false,
      discountUsedCount: 0,
      haggledOutposts: new Set(),
      askedIntel: new Set(),
      askedTips: false,
    };
    this.globalChatterCd = 5.0;
    this.eventCooldowns = {};
    this.subtitleCooldowns = {};
    this.lastZoneNotified = 'pine-valley';
    this.lastComboNotified = 0;
  }

  registerCrewNpc(passenger, opts = {}) {
    const id = passenger.npcId;
    const roleId = passenger.actualRoleId || passenger.claimedRoleId || 'mechanic';
    const support = ROLE_SUPPORT[roleId] || ROLE_SUPPORT.mechanic;
    const hasConflict = !!(opts.hasConflict || passenger.hasConflict);
    const shortName = passenger.firstName || passenger.shortName || passenger.name.split(' ')[0];
    const roleLabel = passenger.role || passenger.claimedRole || 'Kurtulan';
    const tempLabel = passenger.temperamentLabel || 'Sakin';

    this.profiles.set(id, {
      id,
      name: passenger.name,
      shortName,
      role: roleLabel,
      trait: tempLabel,
      greeting: `${shortName} dinliyor kaptan! (${roleLabel} · ${tempLabel}) — ne konuşalım?`,
      roleIcon: passenger.roleIcon,
      claimedRoleId: passenger.claimedRoleId,
      actualRoleId: roleId,
      temperament: passenger.temperament || 'disiplinli',
      temperamentLabel: tempLabel,
      clashesWith: passenger.clashesWith || null,
      voicePitch: passenger.voicePitch || 400,
      isInfected: !!passenger.isInfected,
      liesAboutBuff: !!passenger.liesAboutBuff,
      supportLabel: support.label,
      supportDesc: support.desc,
      supportReply: support.reply,
      supportEffect: support.effect,
    });

    this.states.set(id, {
      mood: hasConflict ? 'gergin' : 'sakin',
      trust: hasConflict ? 40 : 58,
      talkedStory: false,
      specialUsed: false,
      confessedBluff: false,
      hasConflict,
      infectionTimer: passenger.isInfected ? 22 + Math.random() * 12 : -1,
      infectionWarned: false,
    });
  }

  unregisterCrewNpc(npcId) {
    this.profiles.delete(npcId);
    this.states.delete(npcId);
  }

  getProfile(npcId) {
    return this.profiles.get(npcId) || null;
  }

  getState(npcId) {
    return this.states.get(npcId) || { mood: 'sakin', trust: 55, talkedStory: false, specialUsed: false };
  }

  getMoodMeta(mood) {
    return MOOD_META[mood] || MOOD_META.sakin;
  }

  hasActiveConflict() {
    for (const st of this.states.values()) {
      if (st.hasConflict) return true;
    }
    return false;
  }

  // Reactive live subtitle lines for crashes, zombies approaching, fire, pet dog, infected signs!
  getEventSubtitle(eventType, ctx, extra = {}) {
    const nowCd = this.subtitleCooldowns[eventType] || 0;
    if (nowCd > 0) return null;

    const crew = (ctx.passengers || []).filter((p) => this.profiles.has(p.npcId));
    const pick = () => {
      if (crew.length === 0) return null;
      return crew[Math.floor(Math.random() * crew.length)];
    };

    const emit = (cd, speaker, text, tone = 'neutral') => {
      this.subtitleCooldowns[eventType] = cd;
      const prof = speaker ? this.profiles.get(speaker.npcId) : null;
      const speakerLabel = prof ? prof.shortName : extra.speakerName || 'Telsiz';
      const cssTone = tone === 'alert' || tone === 'warn' || tone === 'danger' ? 'danger' : tone === 'good' ? 'good' : 'neutral';
      return {
        npcId: prof ? prof.id : null,
        name: speakerLabel,
        speakerName: speakerLabel,
        roleIcon: prof ? prof.roleIcon : extra.roleIcon || 'chat',
        text,
        tone: cssTone,
        voicePitch: prof ? prof.voicePitch : 420,
      };
    };

    if (eventType === 'crash') {
      const sp = pick();
      if (!sp) return null;
      const lines = [
        'Dikkat et kaptan! Sert çarptık, şasi sallandı!',
        'Ah! Kayaya vurduk — biraz daha dikkatli dön!',
        'Kaporta inledi! Bir parça daha kopmasın!',
        'Sıkı tutunun! Bu gidişle aracı dağıtacağız!',
      ];
      return emit(4.5, sp, lines[Math.floor(Math.random() * lines.length)], 'warn');
    }

    if (eventType === 'zombie_near' || eventType === 'zombie_dog_near' || eventType === 'pyro_near') {
      const sp = pick();
      if (!sp) return null;
      if (eventType === 'zombie_dog_near') {
        return emit(6.5, sp, 'DİKKAT! Enfekte köpek araca çok yaklaştı — çok hızlı koşuyor!', 'danger');
      }
      if (eventType === 'pyro_near') {
        return emit(6.5, sp, 'ALEV ZOMBİSİ! Ateş püskürtmeden uzaklaş ya da ez geç kaptan!', 'danger');
      }
      const zName = extra.zombieLabel || 'Zombiler';
      const lines = [
        `${zName} çok yaklaştı! Gazı kökle ya da mesafe aç!`,
        `Yan camda ${zName.toLowerCase()} var, dikkat et kaptan!`,
        `Aracın dibine kadar geldiler! Ezip geç ya da kaç!`,
      ];
      return emit(6.5, sp, lines[Math.floor(Math.random() * lines.length)], 'danger');
    }

    if (eventType === 'pet_joined') {
      const sp = pick();
      if (!sp) return null;
      return emit(4.0, sp, `${extra.petName || 'Köpek'} ekibe katıldı! Yolda zombilere karşı bize kol kanat gerer.`, 'good');
    }

    if (eventType === 'pet_died') {
      const sp = pick();
      const text = `OLAMAZ!! ${extra.petName || 'Sadık köpeğimiz'} ısırılıp ZOMBİ KÖPEĞE DÖNÜŞTÜ! Üstümüze geliyor, onu durdurmalıyız!`;
      return emit(2.0, sp, text, 'danger');
    }

    if (eventType === 'infected_attack') {
      const sp = pick();
      if (!sp) return null;
      return emit(3.0, sp, `ENFEKTE SALDIRIYOR! ${extra.name || 'O kişi'} üstümüze geliyor, dikkat et!`, 'danger');
    }

    if (eventType === 'crew_murdered') {
      const sp = pick();
      const text = `OLAMAZ!! ${extra.killerName || 'O yolcu'} enfekteymiş — ${extra.victimName || 'ekip arkadaşımızı'} öldürdü! Nasıl fark etmedik?!`;
      return emit(1.0, sp, text, 'danger');
    }

    if (eventType === 'crew_saved_eject') {
      const sp = pick();
      if (!sp) return null;
      return emit(3.0, sp, `Tam zamanında yakaladın kaptan! ${extra.killerName || 'Enfekte'} az kalsın içimizden birini öldürecekti!`, 'good');
    }

    if (eventType === 'backup_survivor') {
      return emit(2.0, null, `ACİL TELSİZ SİNYALİ: İleride yol kenarında ${extra.name || 'yeni bir kurtulan'} yardım istiyor! Radarda işaretlendi.`, 'good');
    }

    if (eventType === 'vehicle_fire') {
      const ff = crew.find((p) => p.actualRoleId === 'firefighter') || pick();
      const text =
        ff && ff.actualRoleId === 'firefighter'
          ? 'ARAÇ TUTUŞTU! [E] ile inip [F] bas, tüpümle saniyeler içinde söndürelim!'
          : 'EYVAH! Alev zombisi aracı yaktı! [E] ile inip [F] ile hemen söndür!';
      return emit(5.0, ff, text, 'alert');
    }

    if (eventType === 'infected_cough') {
      const sp = extra.passenger;
      if (!sp) return null;
      return emit(2.0, sp, 'Öhö... öhö! Kaptan... gözlerim kararıyor... durdurma şu arabayı...', 'alert');
    }

    if (eventType === 'infected_betray') {
      const sp = extra.passenger;
      const victim = extra.victimName;
      const msg = victim
        ? `ENFEKTEYMİŞ! ${sp ? sp.firstName : 'Yolcu'} dönüşüp ${victim}'e saldırdı ve araçtan atladı!`
        : `${sp ? sp.firstName : 'Yolcu'} enfekteymiş! Bize saldırıp araçtan fırladı — dikkat et!`;
      return emit(1.0, null, msg, 'alert');
    }

    if (eventType === 'pet_bark') {
      return emit(5.5, null, `${extra.petName || 'Dostun'} havlayıp zombiye atıldı!`, 'good');
    }

    if (eventType === 'pet_hurt') {
      const sp = pick();
      return emit(5.5, sp, `${extra.petName || 'Köpeğimiz'} yara aldı (%${extra.hp})! Onu koru kaptan!`, 'warn');
    }

    if (eventType === 'checkpoint_locked') {
      const sp = pick();
      return emit(
        4.0,
        sp,
        `Checkpoint bariyeri kilitli! Geçmek için araçta en az ${extra.required} temiz kurtulan olmalı.`,
        'warn'
      );
    }

    return null;
  }

  // Update AI moods, subtitle cooldowns, secret infection timers, and autonomous cabin chatter
  update(dt, ctx) {
    if (this.globalChatterCd > 0) this.globalChatterCd -= dt;
    for (const key of Object.keys(this.eventCooldowns)) {
      if (this.eventCooldowns[key] > 0) this.eventCooldowns[key] -= dt;
    }
    for (const key of Object.keys(this.subtitleCooldowns)) {
      if (this.subtitleCooldowns[key] > 0) this.subtitleCooldowns[key] -= dt;
    }

    const passengers = ctx.passengers || [];
    const crewIds = passengers.map((p) => p.npcId).filter((id) => this.profiles.has(id));
    if (crewIds.length === 0) return { chatter: null, infectedEvent: null };

    // 1. Check secret infected passenger betrayal countdown!
    let infectedEvent = null;
    for (const p of passengers) {
      const st = this.states.get(p.npcId);
      if (!st || !p.isInfected) continue;
      if (st.infectionTimer > 0) {
        st.infectionTimer -= dt;
        if (st.infectionTimer <= 0) {
          infectedEvent = { type: 'betray', npcId: p.npcId, name: p.firstName || p.name, passenger: p };
          break;
        }
        if (!st.infectionWarned && st.infectionTimer <= 10.5) {
          st.infectionWarned = true;
          st.mood = 'gergin';
          infectedEvent = { type: 'cough', npcId: p.npcId, name: p.firstName || p.name, passenger: p };
          break;
        }
      }
    }

    // 2. Live AI mood calculation
    const baseMood =
      ctx.vehicleOnFire || ctx.vehicleBroken || ctx.vehicleFlipped || ctx.hordeGap < 26 || ctx.hullPct < 25
        ? 'gergin'
        : ctx.comboCount >= 3 || ctx.nitroActive || ctx.distToGoal < 160
          ? 'heyecanli'
          : ctx.zoneId !== 'pine-valley' || ctx.batteryPct < 30
            ? 'tetikte'
            : 'sakin';

    for (const id of crewIds) {
      const st = this.states.get(id);
      if (st) st.mood = st.hasConflict ? 'gergin' : baseMood;
    }

    if (this.globalChatterCd > 0) return { chatter: null, infectedEvent };

    const pickByRole = (roleList) => {
      for (const r of roleList) {
        const hit = passengers.find((p) => p.actualRoleId === r && this.profiles.has(p.npcId));
        if (hit) return hit.npcId;
      }
      return crewIds[Math.floor(Math.random() * crewIds.length)];
    };

    const tryEmit = (eventKey, cdSec, speakerId, text) => {
      if ((this.eventCooldowns[eventKey] || 0) > 0) return { chatter: null, infectedEvent };
      this.eventCooldowns[eventKey] = cdSec;
      this.globalChatterCd = 10.5;
      const prof = this.profiles.get(speakerId);
      const st = this.states.get(speakerId);
      return {
        chatter: {
          npcId: speakerId,
          name: prof.shortName,
          fullName: prof.name,
          role: prof.role,
          roleIcon: prof.roleIcon,
          mood: st.mood,
          moodLabel: this.getMoodMeta(st.mood).label,
          text,
          voicePitch: prof.voicePitch,
        },
        infectedEvent,
      };
    };

    if (ctx.vehicleOnFire) {
      const sp = pickByRole(['firefighter', 'mechanic']);
      return tryEmit('fire', 14, sp, 'ARAÇ YANIYOR! [E] ile in, [F] basıp söndürme tüpünü sık!');
    }
    if (ctx.vehicleFlipped) {
      const sp = pickByRole(['mechanic', 'firefighter']);
      return tryEmit('flipped', 18, sp, 'Ters döndük! [E] ile inip [F] bas — hepimiz omuz verip çevirelim!');
    }
    if (ctx.bridgeNearRaised) {
      const sp = pickByRole(['mechanic', 'doctor']);
      return tryEmit('bridge', 24, sp, 'İlerideki asma köprü kalkık! İnip sağdaki kırmızı vanayı [F] ile çevir!');
    }
    if (ctx.nearTraderOutpost) {
      const sp = pickByRole(['mechanic', 'chef']);
      return tryEmit(
        `trader_${ctx.nearTraderOutpost.cfg.id}`,
        45,
        sp,
        `Solda ${ctx.nearTraderOutpost.cfg.label} var! ${ctx.inventory.parts} Hurda Parçanla [F] üzerinden geliştirme bakabiliriz.`
      );
    }
    if (ctx.hordeGap < 28) {
      const sp = pickByRole(['firefighter', 'mechanic']);
      return tryEmit('horde_close', 22, sp, `Sürü ${ctx.hordeGap} metreye kadar indi! Gazı kesme kaptan!`);
    }
    if (ctx.comboCount >= 3 && ctx.comboCount > this.lastComboNotified) {
      this.lastComboNotified = ctx.comboCount;
      const sp = pickByRole(['chef', 'mechanic']);
      return tryEmit('combo', 14, sp, `x${ctx.comboCount} kombo! Hem nitro doldu hem Hurda Parça koptu!`);
    }
    if (ctx.comboCount < 2) this.lastComboNotified = 0;

    if (ctx.zoneId && ctx.zoneId !== this.lastZoneNotified) {
      this.lastZoneNotified = ctx.zoneId;
      const sp = pickByRole(['doctor', 'firefighter']);
      if (ctx.zoneId === 'rocky-slopes') {
        return tryEmit('zone_rocky', 99, sp, 'Seviye 2: Kayalık Yamaçlar! Burada hızlı Enfekte Köpekler dolaşıyor, dikkat!');
      }
      if (ctx.zoneId === 'horde-pass') {
        return tryEmit('zone_pass', 99, sp, 'Seviye 3: Sürü Geçidi! Alev püskürten zombiler aracı yakabilir, hazır ol!');
      }
    }

    // Conflict banter if crew members currently dislike each other!
    if (this.hasActiveConflict() && (this.eventCooldowns.conflict || 0) <= 0) {
      const clashing = passengers.find((p) => this.states.get(p.npcId)?.hasConflict);
      if (clashing) {
        return tryEmit(
          'conflict',
          26,
          clashing.npcId,
          'Bu kabinde gerginlik çok yüksek kaptan! [B] Telsizden aramızı bulmazsan verimimiz düşüyor.'
        );
      }
    }

    // Bluff confession chatter if someone lied about their buff!
    const unconfessedBluffer = passengers.find((p) => p.liesAboutBuff && !p.isInfected && !this.states.get(p.npcId)?.confessedBluff);
    if (unconfessedBluffer && ctx.runTime > 12 && (this.eventCooldowns.bluff || 0) <= 0) {
      const st = this.states.get(unconfessedBluffer.npcId);
      st.confessedBluff = true;
      return tryEmit(
        'bluff',
        30,
        unconfessedBluffer.npcId,
        `Kaptan dürüst olacağım... beni alman için mesleğimde biraz abarttım (${unconfessedBluffer.actualPerkLabel}). Kusura bakma!`
      );
    }

    return { chatter: null, infectedEvent };
  }

  getLiveStatusReport(npcId, ctx) {
    const prof = this.profiles.get(npcId);
    const nextTrader =
      ctx.nextTraderDist !== null ? `En yakın Hurdacı Kaya tezgâhı ${ctx.nextTraderDist}m ileride.` : 'Kaya\'nın tüm tezgâhlarını geçtik.';
    return `${prof.shortName} (${prof.role}) rapor veriyor: Tahliye Tepesi ${ctx.distToGoal}m, sürü ${ctx.hordeGap}m arkada. Gövde %${ctx.hullPct}, batarya %${ctx.batteryPct}, canın %${ctx.health}. ${nextTrader}`;
  }

  getCrewChatMenu(npcId, ctx, activeSubmenu = null) {
    const prof = this.profiles.get(npcId);
    const st = this.states.get(npcId);
    if (!prof || !st) return null;

    if (activeSubmenu === 'story') {
      return {
        prompt: `Ben ${prof.name}. (${prof.temperamentLabel} karakter) Bu vadiden sağ çıkacağımıza inanıyor musun?`,
        options: [
          {
            id: 'branch:encourage',
            label: '“Birbirimize güvenirsek bu vadiden hep birlikte çıkarız.”',
            badge: 'MORAL',
            tone: 'good',
          },
          {
            id: 'branch:realistic',
            label: '“Enfekte ve yalancılar her yerde, gözümüzü açık tutmalıyız.”',
            badge: 'TEMKİN',
            tone: 'warn',
          },
          {
            id: 'branch:joke',
            label: '“En azından yürümek yerine pickup\'ta gidiyoruz, fena mı?”',
            badge: 'ESPRİ',
            tone: 'good',
          },
        ],
      };
    }

    const opts = [
      {
        id: 'status',
        label: '“Yol, araç ve sürü durumu nasıl?”',
        sub: 'Canlı NPC yapay zeka durum raporu',
        badge: 'RAPOR',
        tone: 'good',
      },
      {
        id: 'story',
        label: st.talkedStory ? '“Tekrar sohbet edelim”' : '“Kendinden ve bu yolculuktan bahset”',
        sub: 'Seçenekli sohbet · Güven & Moral etkiler',
        badge: 'SOHBET',
        tone: 'warn',
      },
    ];

    if (st.hasConflict || this.hasActiveConflict()) {
      opts.push({
        id: 'resolve_conflict',
        label: '“Aradaki gerginliği bitirin, hepimiz aynı gemideyiz!”',
        sub: 'Ekip çatışmasını çözer ve tam pasif buff verimini geri getirir',
        badge: 'ARABUL',
        tone: 'warn',
      });
    } else {
      opts.push({
        id: 'banter',
        label: '“Ekipteki diğerleri hakkında ne düşünüyorsun?”',
        sub: 'Araçtaki diğer NPC\'lere göre dinamik yorum',
        badge: 'EKİP',
        tone: 'good',
      });
    }

    opts.push({
      id: 'support',
      label: prof.supportLabel,
      sub: st.specialUsed ? 'Bu koşuda zaten kullanıldı' : prof.supportDesc,
      badge: st.specialUsed ? 'KULLANILDI' : 'DESTEK',
      tone: 'good',
      disabled: st.specialUsed,
    });

    // Şüpheli / Öksüren Yolcuyu Araçtan Atma (Müdahale Şansı!)
    opts.push({
      id: 'eject_suspect',
      label: st.infectionWarned
        ? `“Öksürüyorsun — ENFEKTESİN! Hemen araçtan in!”`
        : `“Senden şüpheleniyorum — Araçtan İndir”`,
      sub: st.infectionWarned
        ? 'ACİL MÜDAHALE: Temiz ekibi öldürmeden önce araçtan at! (Gerçekten enfekteyse +10 İtibar)'
        : 'Enfekteyse ekibi kurtarırsın (+10 İtibar); temizse -12 İtibar kaybedersin!',
      badge: st.infectionWarned ? 'ACİL AT!' : 'AT / KOV',
      tone: 'bad',
    });

    return { prompt: null, options: opts };
  }

  handleCrewChatAction(npcId, actionId, ctx) {
    const prof = this.profiles.get(npcId);
    const st = this.states.get(npcId);
    if (!prof || !st) return null;

    if (actionId === 'status') {
      return { reply: this.getLiveStatusReport(npcId, ctx), submenu: null, effect: null, voicePitch: prof.voicePitch };
    }
    if (actionId === 'story') {
      return {
        reply: `Ben ${prof.name}, ${prof.temperamentLabel} biriyim. Sürü arkamızda ama senin direksiyonuna güvendim. Sen ne diyorsun?`,
        submenu: 'story',
        effect: null,
        voicePitch: prof.voicePitch,
      };
    }
    if (actionId.startsWith('branch:')) {
      const br = actionId.slice(7);
      if (!st.talkedStory) {
        st.trust = Math.min(100, st.trust + (br === 'encourage' ? 14 : 10));
        st.talkedStory = true;
      }
      st.mood = br === 'encourage' ? 'heyecanli' : br === 'realistic' ? 'tetikte' : 'sakin';
      const reply =
        br === 'encourage'
          ? 'Bu sözler ekibe ilaç gibi geldi kaptan! Sonuna kadar arkandayım.'
          : br === 'realistic'
            ? 'Doğru diyorsun, özellikle sığınaktakilere soru sormadan kapıyı açmamak lazım.'
            : 'Haha! Gerçekten de zombilerden yaya kaçmaktan bin kat iyidir!';
      return { reply, submenu: null, effect: null, voicePitch: prof.voicePitch };
    }
    if (actionId === 'resolve_conflict') {
      for (const s of this.states.values()) {
        s.hasConflict = false;
        s.mood = 'sakin';
        s.trust = Math.min(100, s.trust + 10);
      }
      return {
        reply: 'Haklısın kaptan, şu an kavga sırası değil. Barıştık — pasif yeteneklerimizi tam güçle kullanıyoruz!',
        submenu: null,
        effect: { clearConflict: true },
        voicePitch: prof.voicePitch,
      };
    }
    if (actionId === 'banter') {
      const others = (ctx.passengers || []).filter((p) => p.npcId !== npcId);
      const reply =
        others.length > 0
          ? `${others[0].firstName || others[0].name} ile fena ekip olmadık! Yeter ki yeni alacağımız kişi enfekte çıkmasın.`
          : CHECKPOINT_RESTRICTIONS_ENABLED
            ? 'Şimdilik ikimiziz kaptan, checkpointleri aşmak için yoldan temiz ekip arkadaşları bulalım!'
            : 'Şimdilik ikimiziz kaptan, yoldan güvenilir ekip arkadaşları bulursak elimiz daha da güçlenir!';
      return { reply, submenu: null, effect: null, voicePitch: prof.voicePitch };
    }
    if (actionId === 'support' && !st.specialUsed) {
      st.specialUsed = true;
      st.trust = Math.min(100, st.trust + 8);
      st.mood = 'heyecanli';
      return { reply: prof.supportReply, submenu: null, effect: prof.supportEffect, voicePitch: prof.voicePitch };
    }
    if (actionId === 'eject_suspect') {
      return {
        reply: prof.isInfected
          ? 'Lanet olsun... anladın demek!! Sana gösteririm!'
          : 'Ne?! Ben temizim kaptan, beni burada bırakıp büyük hata yapıyorsun!',
        submenu: null,
        effect: { ejectPassengerId: npcId },
        voicePitch: prof.voicePitch,
      };
    }
    return null;
  }

  // =========================================================================
  // TRADER NPC ("Hurdacı Kaya") — Bounded Chat, Intel & Haggling
  // =========================================================================

  getTraderShout(outpost, ctx) {
    if (ctx.vehicleOnFire) return 'ARACIN YANIYOR EVLAT! ÖNCE SÖNDÜR, SONRA ZIRH TAKALIM!';
    if (ctx.hullPct < 45) return 'KAPORTAN DAĞILIYOR EVLAT, UĞRA DA ZIRH TAKAYIM!';
    if (ctx.inventory.parts >= 4) return 'CEBİN HURDA DOLU! GEL DE ARACI CANAVARA ÇEVİRELİM!';
    return outpost.cfg.defaultShout;
  }

  getTraderGreeting(outpost, ctx) {
    const hasMech = (ctx.passengers || []).some((p) => p.actualRoleId === 'mechanic');
    if (outpost.index === 1 && !outpost.visited) {
      return '“Kestirme keçi yolundan senden önce geldim evlat! Kayalık Yamaçlar\'da enfekte köpekler var — tezgâhtan sağlam parça al!”';
    }
    if (outpost.index === 2 && !outpost.visited) {
      return '“Sürü Geçidi son durağına hoş geldin! İleride alev püskürten zombiler kol geziyor, cebindeki hurdaları araca bas!”';
    }
    if (hasMech) {
      return '“Vay, araçta usta bir tamirci var! Meslektaşıma hürmet ederim — pazarlıkta güzellik yaparım!”';
    }
    return `“Hoş geldin kaptan! ${outpost.cfg.label}'nda taze parçalar var. Malzemeni çıkar, konuşup takas edelim!”`;
  }

  getTraderChatOptions(outpost, ctx) {
    const alreadyHaggled = this.traderState.haggledOutposts.has(outpost.cfg.id);
    const hasMech = (ctx.passengers || []).some((p) => p.actualRoleId === 'mechanic');
    return [
      {
        id: 'haggle',
        label: hasMech
          ? '“Ekibimde tamirci var, usta indirimi yapmaz mısın?”'
          : '“Fiyatlar biraz sert Kaya usta, bir indirim koparalım?”',
        sub: alreadyHaggled
          ? 'Bu tezgâhta pazarlık yapıldı'
          : this.traderState.discountAvailable
            ? 'Aktif -1 Hurda indirimin var!'
            : 'Başarılı olursa sonraki geliştirmede -1 Hurda Parça',
        badge: alreadyHaggled ? 'BİTTİ' : 'PAZARLIK',
        tone: 'warn',
        disabled: alreadyHaggled || this.traderState.discountAvailable,
      },
      {
        id: 'intel',
        label: '“İlerideki seviye ve tehlikeler ne durumda?”',
        sub: `${outpost.cfg.zoneHint} için canlı istihbarat`,
        badge: 'BİLGİ',
        tone: 'good',
      },
      {
        id: 'tips',
        label: '“Hurda Parça ve İtibar en hızlı nasıl kazanılır?”',
        sub: 'Ekonomi & itibar tüyoları',
        badge: 'TÜYO',
        tone: 'good',
      },
      {
        id: 'crew_comment',
        label: '“Aracım ve ekibim hakkında ne diyorsun?”',
        sub: 'Hurdacı Kaya\'nın canlı değerlendirmesi',
        badge: 'YORUM',
        tone: 'good',
      },
    ];
  }

  handleTraderChat(outpost, actionId, ctx) {
    const voicePitch = 310;
    const hasMech = (ctx.passengers || []).some((p) => p.actualRoleId === 'mechanic');

    if (actionId === 'haggle') {
      this.traderState.haggledOutposts.add(outpost.cfg.id);
      if (hasMech || ctx.reputation >= 68 || ctx.ownedUpgradeCount >= 1) {
        this.traderState.discountAvailable = true;
        this.traderState.mood = 'heyecanli';
        return {
          reply: hasMech
            ? '“Tamirci dostun hatırına sonraki parça alımında -1 Hurda Parça benden! Hayırlı olsun!”'
            : `“Vadide itibarın sağlam kaptan (İtibar ${ctx.reputation}). Sonraki geliştirmede -1 Hurda Parça indirimin hazır!”`,
          discountGranted: true,
          voicePitch,
        };
      }
      this.traderState.mood = 'tetikte';
      return {
        reply: '“Kusura bakma evlat! İtibarını 68+ yap ya da ekibe bir Tamirci al, sonraki tezgâhta indirim konuşalım.”',
        discountGranted: false,
        voicePitch,
      };
    }

    if (actionId === 'intel') {
      if (outpost.index === 0) {
        return {
          reply: CHECKPOINT_RESTRICTIONS_ENABLED
            ? '“410m noktasında 1. Checkpoint bariyeri var — en az 1 temiz NPC almadan açılmaz! Ardından kalkık nehir köprüsü ve Enfekte Köpekler başlayacak.”'
            : '“410m noktasında 1. Checkpoint açık durumda! Geçtikten sonra kalkık nehir köprüsü ve Enfekte Köpekler başlayacak, dikkatli ol.”',
          voicePitch,
        };
      }
      if (outpost.index === 1) {
        return {
          reply: CHECKPOINT_RESTRICTIONS_ENABLED
            ? '“810m noktasındaki 2. Checkpoint için en az 2 temiz NPC şart! Sonrasında Sürü Geçidi\'nde Alev Püskürten zombiler çıkacak — İtfaiyeci bulursan hemen al!”'
            : '“810m noktasındaki 2. Checkpoint açık! Sonrasında Sürü Geçidi\'nde Alev Püskürten zombiler çıkacak — İtfaiyeci bulursan hemen al!”',
          voicePitch,
        };
      }
      return {
        reply: CHECKPOINT_RESTRICTIONS_ENABLED
          ? '“Tahliye Tepesi hemen ileride! Final kapısı en az 3 temiz NPC olmadan açılmıyor. Sığınaktakilere soru sormadan sakın içeri alma, enfekte çıkabilirler!”'
          : '“Tahliye Tepesi hemen ileride, üs kapısı açık! Yine de sığınaktakilere soru sormadan içeri alma, enfekte çıkabilirler!”',
        voicePitch,
      };
    }

    if (actionId === 'tips') {
      return {
        reply: '“Kamplardaki turuncu dişli sandıklardan, x3 zombi kombolarından ve ağır/köpek/alev zombilerinden Hurda Parça düşer. Enfekteleri deşifre edip devirmek ve temiz insan kurtarmak da itibarını hızla yükseltir!”',
        voicePitch,
      };
    }

    const upCount = ctx.ownedUpgradeCount || 0;
    const cleanCount = (ctx.passengers || []).filter((p) => !p.isInfected).length;
    return {
      reply: `“${ctx.vehicleName} üzerinde ${upCount} geliştirme, içeride ${cleanCount} temiz yolcu görünüyor. ${cleanCount < 3 ? 'Final kapısı için temiz ekip toplamaya devam et!' : 'Final kapısı kotasını doldurmuşsun, tebrikler!' }”`,
      voicePitch,
    };
  }
}

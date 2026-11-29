/**
 * Ortak Hız Hesaplama Sistemi (Unified Speed Modifier System)
 *
 * Koşma (sprint), zemin/arazi yavaşlaması (çamur, bataklık, yüksek ot, yol dışı)
 * ve can kaybına bağlı hareket cezası gibi tüm hız değiştiricileri birbirini bozmadan
 * tek bir merkezi boru hattında (pipeline) birleştirir.
 *
 * Genişletilebilir yapı: Yeni bir hız çarpanı veya sabit eklemek için
 * `setModifier(id, { label, type: 'mul' | 'add', value })` çağrısı yeterlidir.
 */
export class SpeedModifierSystem {
  /**
   * @param {number} baseSpeed - Varsayılan temel yürüme hızı (m/sn)
   * @param {object} [options]
   * @param {number} [options.minSpeed=0.4] - Hesaplanan minimum alt hız sınırı
   * @param {number} [options.maxSpeed=40] - Hesaplanan maksimum üst hız sınırı
   */
  constructor(baseSpeed, options = {}) {
    this.baseSpeed = Math.max(0, baseSpeed);
    this.minSpeed = options.minSpeed ?? 0.4;
    this.maxSpeed = options.maxSpeed ?? 40;
    /** @type {Map<string, { id: string, label: string, type: 'mul'|'add', value: number, order: number }>} */
    this.modifiers = new Map();
  }

  /**
   * Temel hızı günceller (örn. Lab kaydırıcıları ile WALK_SPEED değiştiğinde).
   * @param {number} baseSpeed
   */
  setBaseSpeed(baseSpeed) {
    this.baseSpeed = Math.max(0, baseSpeed);
  }

  /**
   * Belirli bir kimlik (id) ile hız değiştirici ekler veya günceller.
   * @param {string} id - Örn: 'sprint', 'terrain', 'health', 'perk'
   * @param {{ label?: string, type?: 'mul'|'add', value: number, order?: number }} config
   */
  setModifier(id, { label = id, type = 'mul', value = 1, order = 0 }) {
    const safeVal = Number.isFinite(value) ? value : type === 'mul' ? 1 : 0;
    this.modifiers.set(id, {
      id,
      label,
      type,
      value: type === 'mul' ? Math.max(0, safeVal) : safeVal,
      order,
    });
  }

  /**
   * İlgili hız değiştiriciyi kaldırır.
   * @param {string} id
   */
  removeModifier(id) {
    this.modifiers.delete(id);
  }

  /**
   * Tüm hız değiştiricileri temizler.
   */
  clear() {
    this.modifiers.clear();
  }

  /**
   * Aktif tüm değiştiricileri (önce toplamalı 'add', sonra çarpanlı 'mul') uygular.
   * Formül: clamp((baseSpeed + sum(add)) * product(mul), minSpeed, maxSpeed)
   * @returns {number} Nihai hareket hızı (m/sn)
   */
  computeSpeed() {
    let additive = 0;
    let multiplier = 1.0;

    for (const mod of this.modifiers.values()) {
      if (mod.type === 'add') {
        additive += mod.value;
      } else {
        multiplier *= mod.value;
      }
    }

    const raw = Math.max(0, this.baseSpeed + additive) * multiplier;
    if (this.baseSpeed <= 0) return 0;
    return Math.min(this.maxSpeed, Math.max(this.minSpeed, raw));
  }

  /**
   * HUD / Lab telemetrisi için ayrıntılı hız bileşenlerini döner.
   * @returns {{ baseSpeed: number, finalSpeed: number, totalMultiplier: number, modifiers: Array }}
   */
  getBreakdown() {
    const modifiers = Array.from(this.modifiers.values()).sort((a, b) => a.order - b.order);
    const finalSpeed = this.computeSpeed();
    const totalMultiplier = this.baseSpeed > 0 ? finalSpeed / this.baseSpeed : 0;
    return {
      baseSpeed: this.baseSpeed,
      finalSpeed,
      totalMultiplier,
      modifiers,
    };
  }
}

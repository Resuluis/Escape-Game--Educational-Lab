// -----------------------------------------------------------------------------
// Ortak hız çarpanı sistemi (Speed Modifier Stack)
//
// Her etken (koşu, zemin, yorgunluk, hasar ...) kendi kimliğiyle bir çarpan
// yazar; son hız = taban hız × tüm çarpanların çarpımı. Etkenler birbirinin
// değerini ezmez, sırası önemli değildir ve yenisi eklemek tek satırdır:
//
//   player.speedMods.set('yuk', 0.9, 'Ağır Çanta');
//
// Lab paneli breakdown() ile hangi etkenin ne kadar yavaşlattığını gösterir.
// -----------------------------------------------------------------------------

export class SpeedModifierStack {
  constructor() {
    /** @type {Map<string, { mult: number, label: string }>} */
    this.mods = new Map();
  }

  /** Bir etkeni ekler veya günceller. mult = 1 etkisiz demektir. */
  set(id, mult, label = id) {
    this.mods.set(id, { mult: Math.max(0, mult), label });
  }

  /** Etkeni tamamen kaldırır. */
  clear(id) {
    this.mods.delete(id);
  }

  /** Tüm çarpanların çarpımı. */
  get total() {
    let t = 1;
    for (const m of this.mods.values()) t *= m.mult;
    return t;
  }

  /** Taban hıza uygula. */
  apply(baseSpeed) {
    return baseSpeed * this.total;
  }

  /** HUD/Lab için yalnızca etkili (≠1) çarpanların listesi. */
  breakdown() {
    const out = [];
    for (const [id, m] of this.mods) {
      if (Math.abs(m.mult - 1) > 0.005) out.push({ id, label: m.label, mult: m.mult });
    }
    return out;
  }
}

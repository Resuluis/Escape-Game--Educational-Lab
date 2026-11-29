// -----------------------------------------------------------------------------
// Ses olayı sistemi (Noise Events)
//
// Anlık sesler (şişe kırılması, taunt bağırışı ...) buraya yayınlanır. Zombi
// yöneticisi her karede consume() ile bekleyen olayları bir kez okur ve
// yarıçapı içindeki zombiler tepki verir. Oyuncunun sürekli çıkardığı adım
// sesi burada DEĞİL, player.noiseRadius üzerinden okunur.
//
// Yeni bir ses kaynağı eklemek için: noise.emit({ x, z, radius, type: 'kapi' })
// -----------------------------------------------------------------------------

export const NOISE_TYPES = {
  BOTTLE: 'bottle', // Zombiler kaynağa yönelir (investigate)
  BOTTLE_HIT: 'bottle-hit',
  TAUNT: 'taunt', // Zombiler doğrudan oyuncuyu hedefler (aggro)
};

export class NoiseSystem {
  constructor() {
    this.pending = [];
    this.listeners = [];
  }

  /**
   * @param {{x:number, z:number, radius:number, type?:string, linger?:number}} ev
   *   linger: zombinin kaynakta oyalanma süresi (investigate için)
   */
  emit(ev) {
    const event = { type: NOISE_TYPES.BOTTLE, linger: 0, ...ev };
    this.pending.push(event);
    for (const fn of this.listeners) fn(event);
    return event;
  }

  /** Görsel/ses efektleri için dinleyici ekle (ör. Lab'da halka çizimi). */
  onEmit(fn) {
    this.listeners.push(fn);
  }

  /** Bekleyen olayları döndürür ve kuyruğu boşaltır (kare başına bir kez). */
  consume() {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  clear() {
    this.pending = [];
  }
}

// -----------------------------------------------------------------------------
// 1. Şahıs fare ile bakış (Pointer Lock)
//
// Sorun: imlecin iki konumu arasındaki farkla bakış hesaplanınca imleç ekranda
// görünür kalıyor, ekran kenarına gelince bakış takılıyor ve imleç oyunun
// dışına çıkıyordu.
//
// Çözüm: 1. şahısta ekrana tıklanınca imleç tarayıcı tarafından gizlenip
// kilitlenir (Pointer Lock). Bakış, sınırsız göreli fare hareketinden
// (movementX/Y) gelir. ESC kilidi açar. Koşul bitince (3. şahsa geçiş, araca
// binme, duraklatma ...) sync() kilidi kendiliğinden bırakır.
// -----------------------------------------------------------------------------

export class FpMouseLook {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {() => boolean} isActive  Oyun akışı aktif mi? (imleç kilidi / gizleme geçerli mi)
   * @param {(dx:number, dy:number) => void} onLook  Göreli fare hareketi (piksel)
   */
  constructor(canvas, isActive, onLook) {
    this.canvas = canvas;
    this.isActive = isActive;
    this.onLook = onLook;
    this.supported = typeof canvas.requestPointerLock === 'function';
    this._last = null; // Yalnızca Pointer Lock kullanılamıyorsa devreye giren yedek yöntem
    this._requested = false;
    this._cursorHidden = false;
    this._onPointerLockChange = () => {
      this._last = null;
    };
    this._onPointerLockError = () => {
      if (this._requested) this._fallback();
    };
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    // Tarayıcı kilidi reddederse (gömülü sayfa, izin yok ...) yedek yönteme geç — bakış asla ölmesin
    document.addEventListener('pointerlockerror', this._onPointerLockError);
  }

  dispose() {
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    document.removeEventListener('pointerlockerror', this._onPointerLockError);
  }

  _fallback() {
    this.supported = false;
    this._requested = false;
    this._last = null;
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  /** İmleci gizle & kilitle (kullanıcı tıklamasıyla çağrılmalı). */
  requestLock() {
    if (!this.isActive()) return;
    if (!this.supported || this.locked) return;
    this._requested = true;
    try {
      const res = this.canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') res.catch(() => this._fallback());
    } catch {
      // Bazı ortamlar (iframe izinleri vb.) reddedebilir — yedek yönteme düşülür
      this._fallback();
    }
  }

  release() {
    if (this.locked) document.exitPointerLock();
    this._last = null;
  }

  /** pointermove olayını işler. */
  handleMove(e) {
    if (!this.isActive()) return;
    if (this.locked) {
      this.onLook(e.movementX || 0, e.movementY || 0);
      return;
    }
    if (this.supported) return; // Kilitli değilken imleçle bakma yok (tıklayınca kilitlenir)

    // Yedek: Pointer Lock yoksa eski göreli konum yöntemi
    if (this._last) this.onLook(e.clientX - this._last.x, e.clientY - this._last.y);
    this._last = { x: e.clientX, y: e.clientY };
  }

  /**
   * pointerdown için: aktif oyunda kilit yoksa kilidi alır (true döner = ilk tıklama kilide ayrıldı).
   * Kilit zaten varsa false döner → tıklama normal eylem (ör. şişe atma) olarak kullanılır.
   */
  handleDown() {
    if (!this.isActive()) return false;
    if (this.supported && !this.locked) {
      this.requestLock();
      return true;
    }
    return false;
  }

  /** Her karede çağrılır: oyun akmıyorsa kilidi bırakır; aktif oyunda imleci gizler. */
  sync() {
    const active = this.isActive();
    if (!active) {
      if (this.locked) this.release();
      this._last = null;
    }
    // Kilit alınamasa bile aktif oyunda imleç canvas üstünde görünmesin
    if (active !== this._cursorHidden) {
      this._cursorHidden = active;
      this.canvas.style.cursor = active ? 'none' : '';
    }
  }
}

// ============================================================================
// 🔊 SES VE MÜZİK MOTORU (sound.js)
// Harici MP3 dosyası olmadan, tarayıcının kendi Web Audio API'si ile
// kılıç, demir çarpışması, dash, altın, uyarı ve cehennem müziği üretir.
// ============================================================================

export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.musicInterval = null;
        this.isMuted = false;
        this.volume = 0.5;
        this.musicStep = 0;
    }

    // Tarayıcı güvenlik kuralı gereği ses motoru ilk tıklamada başlatılmalıdır
    init() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume();
            return;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume;
        this.masterGain.connect(this.ctx.destination);
    }

    setVolume(val) {
        this.volume = val;
        if (this.masterGain) {
            this.masterGain.gain.value = this.isMuted ? 0 : val;
        }
    }

    // --- 1) KILIÇ SAVURMA SESİ (Rüzgar Yarma / Whoosh) ---
    playSlash() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        // Kısa gürültü (white noise) oluşturup filtreden geçiririz
        const bufferSize = this.ctx.sampleRate * 0.14;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(320, now + 0.13);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        noise.start(now);
    }

    // --- 2) DÜŞMANA VURMA SESİ (Tok Darbe) ---
    playFleshHit() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(170, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);

        gain.gain.setValueAtTime(0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.13);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.13);
    }

    // --- 3) ZIRHLI/KALKANLI DÜŞMANA VURUNCA ÇINLAYAN DEMİR SESİ! ---
    playMetalClang() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        // Metalik tını elde etmek için birbiriyle uyumsuz 3 yüksek frekansı aynı anda çalarız
        const frequencies = [920, 1480, 2380];
        frequencies.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            osc.type = idx === 0 ? 'square' : 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.25);

            gain.gain.setValueAtTime(0.18 / (idx + 1), now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.28);
        });
    }

    // --- 4) DASH (HIZLI ATILMA) SESİ ---
    playDash() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.12);

        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.14);
    }

    // --- 5) ALTIN TOPLAMA SESİ ---
    playCoin() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1150, now);
        osc.frequency.setValueAtTime(1550, now + 0.05);

        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.16);
    }

    // --- 6) ÖZEL YETENEK & PATLAMA SESİ ---
    playSkill() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.3);

        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.32);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.32);
    }

    // --- 7) BOSS / MİNİ-BOSS TEHLİKE UYARI SESİ (Dash Zamanı!) ---
    playBossWarning() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(520, now + 0.25);

        gain.gain.setValueAtTime(0.26, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.35);
    }

    // --- 8) HASAR ALMA SESİ ---
    playPlayerHurt() {
        if (!this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(120, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.2);

        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.22);
    }

    // --- 9) KARANLIK CEHENNEM MÜZİĞİ DÖNGÜSÜ ---
    startMusic() {
        this.init();
        if (this.musicInterval) return;

        // Koyu D Minor / Phrygian cehennem notaları (Hz)
        const bassNotes = [73.42, 73.42, 77.78, 73.42, 87.31, 77.78, 69.30, 73.42]; // D2, Eb2, F2, C#2
        const leadNotes = [293.66, 0, 311.13, 349.23, 0, 293.66, 277.18, 0];

        this.musicInterval = setInterval(() => {
            if (!this.ctx || this.isMuted || this.ctx.state !== 'running') return;

            const now = this.ctx.currentTime;
            const step = this.musicStep % bassNotes.length;
            this.musicStep++;

            // Bas nabzı
            const bassOsc = this.ctx.createOscillator();
            const bassGain = this.ctx.createGain();
            bassOsc.type = 'sawtooth';
            bassOsc.frequency.setValueAtTime(bassNotes[step], now);

            const bassFilter = this.ctx.createBiquadFilter();
            bassFilter.type = 'lowpass';
            bassFilter.frequency.value = 240;

            bassGain.gain.setValueAtTime(0.18, now);
            bassGain.gain.exponentialRampToValueAtTime(0.01, now + 0.38);

            bassOsc.connect(bassFilter);
            bassFilter.connect(bassGain);
            bassGain.connect(this.masterGain);
            bassOsc.start(now);
            bassOsc.stop(now + 0.39);

            // Melodik ürpertici nota
            const leadFreq = leadNotes[step];
            if (leadFreq > 0) {
                const leadOsc = this.ctx.createOscillator();
                const leadGain = this.ctx.createGain();
                leadOsc.type = 'triangle';
                leadOsc.frequency.setValueAtTime(leadFreq, now);

                leadGain.gain.setValueAtTime(0.06, now);
                leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

                leadOsc.connect(leadGain);
                leadGain.connect(this.masterGain);
                leadOsc.start(now);
                leadOsc.stop(now + 0.45);
            }
        }, 420); // ~142 BPM karanlık tempo
    }
}

// ============================================================================
// 🎨 ÜCRETSİZ PROSEDÜREL DOKU ÜRETİCİ (textures.js)
// Harici dosya indirmeye gerek kalmadan taş, buz, altın ve lav dokuları üretir!
// ============================================================================

import * as THREE from 'three';

export function createStoneTexture(baseHex, accentHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#' + baseHex.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.14)';
        const size = 2 + Math.random() * 18;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, size, size);
    }

    ctx.strokeStyle = '#' + accentHex.toString(16).padStart(6, '0');
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 22; i++) {
        ctx.beginPath();
        let x = Math.random() * 512;
        let y = Math.random() * 512;
        ctx.moveTo(x, y);
        for (let s = 0; s < 6; s++) {
            x += (Math.random() - 0.5) * 100;
            y += (Math.random() - 0.5) * 100;
            ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
}

export function createLiquidTexture(liquidHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#' + liquidHex.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 500; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.arc(Math.random() * 512, Math.random() * 512, 5 + Math.random() * 22, 0, Math.PI * 2);
        ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    return tex;
}

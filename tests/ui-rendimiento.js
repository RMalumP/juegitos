// Rendimiento y fallos visuales (v2.28.0):
//  R1 · ningún juego de acción pide fotogramas con la partida terminada ni con la ventana cerrada; Flappy se reanuda al reabrirlo.
//  R2 · Pong: «Nueva partida» para la anterior · Frogger: el GAME OVER no aparece sobre una partida nueva.
//  R3 · Invaders: no se come los espacios ni revive desde otras ventanas; al morir no reinicia al soltar el dedo.
//  V1 · iconos del escritorio en 320 px · V2 títulos de los menús · V3 teclas del Sudoku · V4 botón © · V5 proporción de Breakout y Flappy ·
//  V6 lienzos de Tetris · V7 «Girar» de la Ruleta · V8 móvil girado · V9 contraste de las blancas · V10 fase del Póquer en español.
// Uso: node tests/ui-rendimiento.js
const { entorno, wait, ok, fin } = require('./helpers');

(async () => {
  const env = await entorno(9792, 9791);
  const nuevo = async (viewport, extra) => {
    const c = await env.contexto(Object.assign({ viewport, isMobile: true }, extra));
    await c.addInitScript(() => { window.__raf = 0; const R = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => R(t => { window.__raf++; f(t); }); });
    const p = await env.pagina(c, viewport.width + 'x' + viewport.height); p.on('dialog', d => d.dismiss());
    await p.evaluate(() => { localStorage.clear(); document.getElementById('startScreen').style.display = 'none'; });
    p.cdp = await c.newCDPSession(p);
    p.fps = async () => { const a = await p.evaluate(() => window.__raf); await wait(500); return (await p.evaluate(() => window.__raf)) - a; };
    p.abrir = async g => { await p.evaluate(g => window.openGame(g), g.toLowerCase()); await p.waitForFunction(g => document.querySelector('#win' + g + ' canvas, #win' + g + ' button, #win' + g + ' .sudNumBtn'), g); await wait(450); };
    p.cerrar = g => p.click('#btnClose' + g);
    p.hasta = (f, ms) => p.waitForFunction(f, null, { timeout: ms || 45000, polling: 100 });
    return p;
  };
  const M = { width: 390, height: 844 };

  await Promise.all([
    // ---------- Flappy, Pong y Frogger ----------
    (async () => {
      const p = await nuevo(M);
      await p.abrir('Flap'); await p.evaluate(() => { flapAletear(); }); await wait(150); await p.cerrar('Flap');
      ok(await p.fps() === 0, 'Flappy cerrado no pide fotogramas');
      const y = await p.evaluate(() => flapEstado().by); await p.abrir('Flap');
      ok((await p.evaluate(() => flapEstado().by)) === y && await p.evaluate(() => flapEstado().fase) === 'jugando', 'Flappy reabierto a mitad de partida espera en pausa');
      await p.evaluate(() => flapAletear()); ok(await p.fps() > 5, 'y al tocar sigue la partida (antes se quedaba congelado)');
      await p.hasta(() => flapEstado().fase === 'muerto'); await wait(1500); ok(await p.fps() === 0, 'Flappy no pide fotogramas con el pájaro en el suelo');
      await p.click('#flap-again'); ok(await p.fps() > 5 && await p.evaluate(() => flapEstado().fase) === 'listo', 'Flappy: «otra vez» vuelve a arrancar'); await p.cerrar('Flap');

      await p.abrir('Pong'); await p.click('#pong-startBtn'); await wait(200); await p.click('#pongNewGame');
      ok(await p.fps() === 0, 'Pong: el menú «Nueva partida» para la partida anterior');
      await p.click('#pong-startBtn'); await wait(200); await p.evaluate(() => pausePong());
      ok(/CONTINUAR/.test(await p.textContent('#pong-startBtn')), 'Pong en pausa ofrece continuar'); await p.click('#pongNewGame');
      ok(/INICIAR/.test(await p.textContent('#pong-startBtn')), 'Pong: tras pausa y «Nueva partida» el botón inicia (no continúa la vieja)'); await p.cerrar('Pong');

      const morir = () => p.evaluate(async () => { const t = Date.now(); while (+document.getElementById('frog-livesEl').textContent > 0 && Date.now() - t < 40000) { document.getElementById('frogBtnUp').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 60)); } });
      await p.abrir('Frog'); await p.click('#frog-startBtn'); await morir(); await p.click('#frogNewGame'); await wait(900);
      ok(!(await p.evaluate(() => document.getElementById('frogGameOver').classList.contains('show'))), 'Frogger: empezar otra partida justo al morir no enseña el GAME OVER de la anterior');
      await p.click('#frog-startBtn'); await morir(); await p.hasta(() => document.getElementById('frogGameOver').classList.contains('show'), 3000);
      ok(await p.fps() === 0, 'Frogger no pide fotogramas en GAME OVER'); await p.close();
    })(),
    // ---------- Asteroids ----------
    (async () => {
      const p = await nuevo(M); await p.abrir('Ast'); await p.evaluate(() => [...document.querySelectorAll('.astLevelCell')].pop().click()); await p.click('#ast-startBtn');
      await p.hasta(() => document.getElementById('astGameOver').classList.contains('show'), 90000);
      await wait(100); ok(await p.fps() === 0, 'Asteroids no pide fotogramas en GAME OVER'); await p.click('#ast-restartBtn'); ok(await p.fps() > 5, 'Asteroids: reiniciar vuelve a arrancar'); await p.close();
    })(),
    // ---------- Invaders ----------
    (async () => {
      const p = await nuevo(M); await p.abrir('Inv'); await p.evaluate(() => [...document.querySelectorAll('.invLevelCell')].pop().click()); await p.click('#inv-startBtn');
      const b = await p.locator('#invTouchZone').boundingBox(), y = b.y + b.height / 2, toca = (type, x) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] });
      await toca('touchStart', b.x + 40); await toca('touchMove', b.x + 120);
      const parado = async () => { for (let i = 0; i < 160; i++) if (await p.fps() === 0) return true; return false; };
      ok(await parado(), 'Invaders no pide fotogramas en GAME OVER');
      await toca('touchEnd'); ok(await p.fps() === 0, 'Invaders: soltar el dedo con el que se jugaba no empieza otra partida');
      await wait(300); await p.cerrar('Inv'); await p.abrir('Word'); await p.keyboard.press('Enter'); ok(await p.fps() === 0, 'Intro en otra ventana no revive Invaders'); await p.cerrar('Word');
      await p.abrir('Sala'); await p.click('#salaNombre'); await p.keyboard.type('Ana Luz'); ok(await p.inputValue('#salaNombre') === 'Ana Luz', 'se pueden escribir espacios tras haber abierto Invaders'); await p.cerrar('Sala');
      await p.abrir('Inv'); await toca('touchStart', b.x + 40); await toca('touchEnd'); ok(await p.fps() > 5, 'Invaders: un toque nuevo sí empieza otra partida'); await p.close();
    })(),
    // ---------- móvil de 320 px ----------
    (async () => {
      const p = await nuevo({ width: 320, height: 568 });
      const cortados = await p.evaluate(() => { const r = document.getElementById('icons').getBoundingClientRect(); return [...document.querySelectorAll('#icons .deskIcon')].filter(e => { const b = e.getBoundingClientRect(); return b.right > r.right + 1 || b.bottom > r.bottom + 1; }).length; });
      ok(cortados === 0, 'a 320 px se ven enteros todos los iconos del escritorio (' + cortados + ' cortados)');
      for (const [g, sel] of [['Domino', '.doMenu'], ['Oca', '.ocMenu']]) { await p.abrir(g); ok(await p.evaluate(([g, s]) => { const m = document.querySelector('#win' + g + ' ' + s); m.scrollTop = 0; return m.querySelector('h1').getBoundingClientRect().top >= m.getBoundingClientRect().top; }, [g, sel]), g + ': se puede ver el título del menú a 320 px'); await p.cerrar(g); }
      await p.abrir('Tetris'); ok(await p.evaluate(() => ['tetHC', 'tetNC'].every(i => { const c = document.getElementById(i), a = c.getBoundingClientRect(), b = c.parentElement.getBoundingClientRect(); return a.right <= b.right; })), 'Tetris: «Hold» y «Next» no se salen de su recuadro');
      ok(await p.evaluate(() => /pixelated|crisp/.test(getComputedStyle(document.getElementById('tet-bc')).imageRendering)), 'Tetris: el tablero se amplía nítido'); await p.close();
    })(),
    // ---------- resto de fallos visuales ----------
    (async () => {
      const p = await nuevo(M);
      ok(await p.isVisible('#creditsBtn'), 'el botón © se ve en el escritorio');
      await p.abrir('Sud'); ok(!(await p.isVisible('#creditsBtn')), 'y no tapa los mandos con una ventana abierta');
      ok(await p.evaluate(() => getComputedStyle(document.querySelector('.sudNumBtn')).textAlign) === 'center', 'Sudoku: los números de las teclas van centrados'); await p.cerrar('Sud');
      for (const [g, id, prop] of [['Brk', 'brkC', 320 / 420], ['Flap', 'flapC', 288 / 460]]) { await p.abrir(g); const r = await p.evaluate(i => { const b = document.getElementById(i).getBoundingClientRect(); return b.width / b.height; }, id); ok(Math.abs(r / prop - 1) < 0.02, g + ': el tablero no se deforma (' + r.toFixed(3) + ')'); await p.cerrar(g); }
      await p.abrir('Roul'); ok(await p.evaluate(() => { const b = document.getElementById('roulSpinBtn').getBoundingClientRect(), w = document.getElementById('roulWrap').getBoundingClientRect(); return b.bottom <= w.bottom + 1; }), 'Ruleta: «Girar» siempre a la vista'); await p.cerrar('Roul');
      await p.abrir('Poker'); await p.getByText('Empezar partida').click(); await wait(300); ok(await p.textContent('#pkStageLbl') === 'REPARTO', 'Póquer: la fase de reparto sale en español'); await p.close();
      const d = await nuevo({ width: 1366, height: 768 }, { isMobile: false, hasTouch: false });
      await d.abrir('Roul'); ok(await d.evaluate(() => document.getElementById('roulSpinBtn').getBoundingClientRect().bottom <= document.getElementById('roulWrap').getBoundingClientRect().bottom + 1), 'Ruleta: «Girar» a la vista en ordenador'); await d.close();
      const l = await nuevo({ width: 844, height: 390 });
      for (const g of ['Frog', 'Pac', 'Ast', 'G2048', 'Ahor', 'Sol']) ok(await l.evaluate(g => /Gira el móvil/.test(getComputedStyle(document.getElementById('win' + g), '::after').content), g), g + ' apaisado pide girar el móvil'); await l.close();
    })()
  ]);
  await env.cerrar(); fin();
})().catch(e => { console.error(e); process.exit(1); });

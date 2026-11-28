import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, Gauge, RotateCcw, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';

type Traffic = { lane: number; depth: number; color: string };
type GameState = { active: boolean; crashed: boolean; lane: number; speed: number; distance: number; score: number; traffic: Traffic[]; spawn: number; elapsed: number };
const freshGame = (): GameState => ({ active: false, crashed: false, lane: 0, speed: 0, distance: 0, score: 0, traffic: [], spawn: 0, elapsed: 0 });
const trafficColors = ['#f3b941', '#ee5264', '#66d9d1', '#a78bfa'];

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameState>(freshGame());
  const keysRef = useRef(new Set<string>());
  const [hud, setHud] = useState({ score: 0, speed: 0, active: false, crashed: false });

  function steer(direction: number) {
    const game = gameRef.current;
    if (!game.active) return;
    game.lane = Math.max(-1, Math.min(1, game.lane + direction));
  }

  function startGame() {
    gameRef.current = { ...freshGame(), active: true };
    setHud({ score: 0, speed: 0, active: true, crashed: false });
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    let last = performance.now();
    let lastHud = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const drawCar = (x: number, y: number, scale: number, color: string, player = false) => {
      const w = (player ? 66 : 52) * scale;
      const h = (player ? 112 : 88) * scale;
      ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#070a12';
      ctx.beginPath(); ctx.ellipse(0, h * .42, w * .72, h * .11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#11141c';
      ctx.fillRect(-w * .56, -h * .25, w * .18, h * .38); ctx.fillRect(w * .38, -h * .25, w * .18, h * .38);
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-w * .43, h * .43); ctx.lineTo(-w * .5, -h * .06); ctx.lineTo(-w * .31, -h * .46); ctx.lineTo(w * .31, -h * .46); ctx.lineTo(w * .5, -h * .06); ctx.lineTo(w * .43, h * .43); ctx.closePath(); ctx.fill();
      ctx.fillStyle = player ? '#142233' : '#17202a'; ctx.beginPath(); ctx.moveTo(-w * .3, -h * .12); ctx.lineTo(-w * .23, -h * .38); ctx.lineTo(w * .23, -h * .38); ctx.lineTo(w * .3, -h * .12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = player ? '#b8f4f5' : '#ffdb9b'; ctx.fillRect(-w * .34, h * .3, w * .17, h * .07); ctx.fillRect(w * .17, h * .3, w * .17, h * .07);
      ctx.fillStyle = '#080b10'; ctx.fillRect(-w * .43, h * .02, w * .86, h * .065);
      if (player) { ctx.shadowColor = '#36dfdd'; ctx.shadowBlur = 25; ctx.strokeStyle = 'rgba(71,244,235,.8)'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    };
    const render = (now: number) => {
      const game = gameRef.current;
      const dt = Math.min((now - last) / 1000, .04); last = now;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const horizon = h * .28, bottom = h * 1.06, cx = w * .5;
      if (game.active) {
        game.elapsed += dt;
        game.speed = Math.min(218, game.speed + dt * 55);
        game.distance += dt * (game.speed / 15);
        game.score = Math.floor(game.distance * 10);
        game.spawn -= dt;
        if (game.spawn <= 0) { game.traffic.push({ lane: Math.floor(Math.random() * 3) - 1, depth: 0, color: trafficColors[Math.floor(Math.random() * trafficColors.length)] }); game.spawn = Math.max(.72, 1.48 - game.speed / 280) * (.78 + Math.random() * .4); }
        game.traffic.forEach(car => car.depth += dt * (.31 + game.speed / 580));
        game.traffic = game.traffic.filter(car => car.depth < 1.12);
        if (game.traffic.some(car => car.lane === game.lane && car.depth > .82 && car.depth < .96)) { game.active = false; game.crashed = true; }
        if (now - lastHud > 110) { setHud({ score: game.score, speed: Math.round(game.speed), active: game.active, crashed: game.crashed }); lastHud = now; }
      }
      const roadBend = Math.sin(game.distance * .012) * w * .045;
      const roadCenter = (y: number) => cx + roadBend * Math.max(0, (y - horizon) / (bottom - horizon));
      const roadHalf = (y: number) => 34 + (y - horizon) / (bottom - horizon) * w * .47;
      const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#101c32'); sky.addColorStop(.44, '#27465a'); sky.addColorStop(.72, '#c47c4c'); sky.addColorStop(1, '#172019'); ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      const sun = ctx.createRadialGradient(cx, horizon - h * .09, 2, cx, horizon - h * .09, h * .22); sun.addColorStop(0, 'rgba(255,224,155,.72)'); sun.addColorStop(1, 'rgba(255,188,102,0)'); ctx.fillStyle = sun; ctx.fillRect(cx - h * .22, horizon - h * .31, h * .44, h * .44);
      // Distant mountains and roadside silhouettes
      ctx.fillStyle = '#263445'; ctx.beginPath(); ctx.moveTo(0, horizon + 15); for (let x = 0; x <= w + 30; x += 30) ctx.lineTo(x, horizon + 8 + Math.sin(x * .025) * 18 + Math.sin(x * .009) * 28); ctx.lineTo(w, horizon + 55); ctx.lineTo(0, horizon + 55); ctx.fill();
      ctx.fillStyle = '#1a281f'; ctx.fillRect(0, horizon + 32, w, h - horizon - 32);
      ctx.fillStyle = '#22282c'; ctx.beginPath(); ctx.moveTo(cx - 25, horizon); ctx.lineTo(cx + 25, horizon); ctx.lineTo(cx + w * .55 + roadBend, bottom); ctx.lineTo(cx - w * .55 + roadBend, bottom); ctx.closePath(); ctx.fill();
      // Road shoulders
      for (let i = 0; i < 18; i++) { const z = ((i / 18 + (game.distance * .013) % 1) % 1); const y = horizon + z * z * (bottom - horizon); const x = roadCenter(y), half = roadHalf(y), stripe = Math.floor((i + game.distance * .2)) % 2 === 0; ctx.fillStyle = stripe ? '#f3e9d8' : '#e65a48'; const sh = 2 + z * 14; ctx.fillRect(x - half - sh, y, sh, 3 + z * 6); ctx.fillRect(x + half, y, sh, 3 + z * 6); }
      // Lane markers flow toward the driver
      for (let i = 0; i < 18; i++) { const z = ((i / 18 + (game.distance * .018) % 1) % 1); const y = horizon + z * z * (bottom - horizon); if (Math.floor((i + game.distance * .42)) % 2 === 0) { const x = roadCenter(y), half = roadHalf(y), lineW = 1 + z * 4, lineH = 2 + z * 25; ctx.fillStyle = 'rgba(226,224,205,.72)'; ctx.fillRect(x - half / 3 - lineW / 2, y, lineW, lineH); ctx.fillRect(x + half / 3 - lineW / 2, y, lineW, lineH); } }
      // Horizon glow and subtle vignette
      const glow = ctx.createLinearGradient(0, horizon - 8, 0, horizon + 35); glow.addColorStop(0, 'rgba(255,190,105,0)'); glow.addColorStop(1, 'rgba(255,190,105,.22)'); ctx.fillStyle = glow; ctx.fillRect(0, horizon - 8, w, 44);
      game.traffic.slice().sort((a,b)=>a.depth-b.depth).forEach(car => { const y = horizon + car.depth * car.depth * (bottom - horizon); const x = roadCenter(y) + car.lane * roadHalf(y) * .62; drawCar(x, y, .25 + car.depth * 1.03, car.color); });
      const playerY = h * .82, playerX = roadCenter(playerY) + game.lane * roadHalf(playerY) * .62;
      drawCar(playerX, playerY, Math.max(.72, Math.min(w / 760, 1.18)), '#25c5c7', true);
      // dashboard color wash
      const shade = ctx.createLinearGradient(0, h * .72, 0, h); shade.addColorStop(0, 'rgba(5,8,12,0)'); shade.addColorStop(1, 'rgba(5,8,12,.55)'); ctx.fillStyle = shade; ctx.fillRect(0, h * .72, w, h * .28);
      frame = requestAnimationFrame(render);
    };
    const keyDown = (event: KeyboardEvent) => {
      if (['ArrowLeft','ArrowRight','ArrowUp',' '].includes(event.key)) event.preventDefault();
      const keys = keysRef.current; if (keys.has(event.key)) return; keys.add(event.key);
      if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') steer(-1);
      if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') steer(1);
      if ((event.key === ' ' || event.key === 'Enter') && !gameRef.current.active) startGame();
    };
    const keyUp = (event: KeyboardEvent) => keysRef.current.delete(event.key);
    window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp);
    frame = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', resize); window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp); };
  }, []);

  return <main className="racer-page">
    <canvas ref={canvasRef} className="racer-canvas" aria-label="3D perspective car racing game" />
    <header className="racer-topbar"><Link className="racer-back" to="/"><ArrowLeft size={17}/> CureTrics</Link><div className="racer-title"><span>ARCADE / 001</span><strong>NEON <i>RUN</i></strong></div><div className="racer-status"><span className={hud.active ? 'status-light live' : 'status-light'}/>{hud.active ? 'ON TRACK' : 'READY'}</div></header>
    <div className="racer-hud"><div className="hud-card"><span><Trophy size={14}/> DISTANCE</span><strong>{String(hud.score).padStart(5, '0')}</strong></div><div className="hud-card"><span><Gauge size={14}/> SPEED</span><strong>{hud.speed}<small> km/h</small></strong></div></div>
    {!hud.active && <section className="racer-overlay"><span className="racer-kicker">A SUNSET SPRINT</span><h1>{hud.crashed ? <>RUN <i>OVER</i></> : <>NEON <i>RUN</i></>}</h1><p>{hud.crashed ? 'You hit traffic. Catch your breath and take another run.' : 'Pick a lane. Keep your eyes up. See how far you can go.'}</p><button className="racer-start" onClick={startGame}>{hud.crashed ? <RotateCcw size={17}/> : <ArrowUp size={17}/>} {hud.crashed ? 'RACE AGAIN' : 'START YOUR ENGINE'}</button><small>← → or A / D TO STEER <b>·</b> AVOID THE TRAFFIC</small></section>}
    {hud.active && <div className="racer-hint">← &nbsp; STEER &nbsp; →</div>}
    <div className="racer-mobile-controls"><button onPointerDown={() => steer(-1)} aria-label="Steer left">←</button><button onPointerDown={() => steer(1)} aria-label="Steer right">→</button></div>
    <footer className="racer-footer"><span>NEON RUN <i>·</i> ENDLESS HIGHWAY</span><span>BUILT FOR THE OPEN ROAD</span></footer>
  </main>;
}

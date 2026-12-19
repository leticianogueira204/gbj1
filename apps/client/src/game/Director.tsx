/**
 * "Diretor" de jogo no cliente: detecta proximidade (veículos, portas, NPCs, estações,
 * pontos de interiores), mostra o botão de interação, avança as etapas da missão rastreada
 * (o servidor valida tudo) e desenha marcadores 3D (pistas, checkpoints, destinos).
 */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { POIS, NPCS, TRAVEL, missionById, npcById, poiById, JOBS, type MissionStep, type TravelRoute, type DialogueLine } from '@gbj/shared';
import { useGame, local, type Prompt } from '../state/store';
import { vehicles, send, missionStep } from './net/network';
import { enterVehicle, exitVehicle, stamina } from './player/LocalPlayer';
import { interiorFor, interiorOrigin, interiorSpots, type Spot } from './interiors/interiorLayout';
import { sfx } from '../audio/audio';
import { emitFx } from './world/Effects';

/* ------------------------------ Trabalhos (jobs) ------------------------------ */
export interface ActiveJob {
  id: string;
  startedAt: number;
  stage: 0 | 1;
  from: { x: number; z: number; name: string };
  to: { x: number; z: number; name: string };
}
export const jobState: { job: ActiveJob | null } = { job: null };

export function startJob(id: string) {
  const job = JOBS.find((j) => j.id === id);
  if (!job) return;
  const pool = POIS.filter((p) => p.district === 'copacabana' && p.id !== 'mall');
  const a = pool[Math.floor(Math.random() * pool.length)];
  let b = pool[Math.floor(Math.random() * pool.length)];
  if (b.id === a.id) b = pool[(pool.indexOf(a) + 3) % pool.length];
  jobState.job = { id, startedAt: Date.now(), stage: 0, from: { x: a.x, z: a.z + 4, name: a.name }, to: { x: b.x, z: b.z + 4, name: b.name } };
  useGame.getState().notify('info', `💼 ${job.name}: busque em ${a.name} e leve até ${b.name}`);
  useGame.setState({ menu: null });
}

/* ------------------------------ Diálogos ------------------------------ */
const NPC_SMALLTALK: Record<string, string> = {
  jorge: 'Qualquer coisa, é só chamar o porteiro! E não corram no saguão, hein?',
  didi: 'Água de coco geladinha! Ah, e o pôr do sol daqui é o mais bonito do mundo.',
  neide: 'Quer um carro emprestado? Entra na garagem e fala comigo lá dentro!',
  lia: 'O recorde do Pixel Corredor está esperando por vocês!',
  helena: 'O museu guarda a memória da cidade. Cada objeto conta uma história.',
  tito: 'Remar é trabalho em equipe. Igual amizade!',
  carlinhos: 'Esse gramado já viu cada gol bonito...',
  lu: 'O trenzinho sobe pela floresta até o Cristo. A vista é de tirar o fôlego!',
  otavio: '...',
  bia: 'Sorria! Toda foto boa começa com um sorriso.',
};

export function openDialogue(lines: DialogueLine[], onDone?: () => void) {
  useGame.setState({ dialogue: { lines, index: 0, onDone } });
}

/* ------------------------------ Ações de interiores ------------------------------ */
export function enterInterior(poiId: string) {
  const def = interiorFor(poiId);
  if (!def) return;
  const o = interiorOrigin(poiId);
  useGame.setState({ interior: poiId });
  local.teleport = { x: o.x, y: o.y + 1.2, z: o.z + def.d / 2 - 3 };
  local.cameraYaw = Math.PI;
  sfx('door');
}

export function leaveInterior() {
  const id = useGame.getState().interior;
  if (!id) return;
  const p = poiById(id);
  useGame.setState({ interior: '', homeVisit: null });
  local.teleport = { x: p.x, y: 1.5, z: p.z + 3 };
  local.cameraYaw = 0;
  sfx('door');
}

function runSpot(s: Spot) {
  const g = useGame.getState();
  switch (s.action) {
    case 'exit': leaveInterior(); break;
    case 'shop': g.set({ menu: 'shop' }); break;
    case 'hair': g.set({ menu: 'hair' }); break;
    case 'dealer': g.set({ menu: 'dealer' }); break;
    case 'garage': g.set({ menu: 'garage' }); break;
    case 'home': g.set({ menu: 'home' }); break;
    case 'jobs': g.set({ menu: 'jobs' }); break;
    case 'loaner':
      send({ t: 'vehicle:spawn', id: 'loaner' });
      leaveInterior();
      g.notify('info', 'Dona Neide deixou o Bolinha na porta. Toque em "Entrar no veículo"!');
      break;
    case 'rest':
      stamina.value = 100;
      stamina.health = 100;
      g.notify('success', '😴 Descansou! Energia cheia.');
      break;
    case 'eat': send({ t: 'food:buy' }); stamina.value = Math.max(stamina.value, 0); break;
    case 'arcade': openArcade(); break;
    case 'exhibit': openDialogue([{ speaker: 'player', text: s.text ?? '' }]); break;
  }
}

/** abre o minigame do fliperama; se a missão rastreada pedir, reporta a pontuação a ela */
export function openArcade() {
  const g = useGame.getState();
  const started = Date.now();
  const t = currentStep();
  const target = t?.step.kind === 'minigame' && t.step.game === 'arcade-runner' ? t.step.target : 500;
  g.set({
    minigame: {
      game: 'arcade-runner',
      target,
      onScore: (score) => {
        const cur = currentStep();
        if (cur?.step.kind === 'minigame' && cur.step.game === 'arcade-runner') missionStep(cur.id, cur.step.id, { score });
        send({ t: 'minigame:score', game: 'arcade-runner', score, startedAt: started });
      },
    },
  });
}

export function openStepMinigame() {
  const t = currentStep();
  if (!t || t.step.kind !== 'minigame') return;
  const { id, step } = t;
  useGame.getState().set({ minigame: { game: step.game, target: step.target, onScore: (score) => missionStep(id, step.id, { score }) } });
}

export function currentStep(): { id: string; step: MissionStep; index: number } | null {
  const g = useGame.getState();
  const id = g.trackedMission;
  if (!id || !g.save) return null;
  const m = missionById(id);
  const p = g.save.missions[id];
  if (!m || !p || p.status !== 'active') return null;
  const step = m.steps[p.step];
  return step ? { id, step, index: p.step } : null;
}

/* ------------------------------ Componente ------------------------------ */
const near = (ax: number, az: number, bx: number, bz: number, r: number) => (ax - bx) ** 2 + (az - bz) ** 2 < r * r;

export function Director() {
  const lastSent = useRef<Record<string, number>>({});
  const promptKey = useRef('');
  const markers = useRef<THREE.Group>(null!);
  const beacon = useRef<THREE.Mesh>(null!);
  const ringRef = useRef<THREE.Mesh>(null!);
  const items = useRef<THREE.InstancedMesh>(null!);
  const halos = useRef<THREE.InstancedMesh>(null!);
  const tmp = useMemo(() => new THREE.Matrix4(), []);

  const throttle = (key: string, ms = 1200) => {
    const now = performance.now();
    if ((lastSent.current[key] ?? 0) + ms > now) return false;
    lastSent.current[key] = now;
    return true;
  };

  useFrame(({ clock }) => {
    const g = useGame.getState();
    if (!g.save) return;
    const busy = !!(g.menu || g.dialogue || g.puzzle || g.minigame || g.cutscene);
    let prompt: (Prompt & { key: string }) | null = null;
    const set = (key: string, label: string, action: () => void) => {
      if (!prompt) prompt = { key, label, action };
    };

    const cur = currentStep();
    // força tempestade na etapa de sobrevivência
    const wantStorm = cur?.step.kind === 'shelter' ? 'storm' : null;
    if (g.forcedWeather !== wantStorm) useGame.setState({ forcedWeather: wantStorm });

    /* ---- interações por proximidade ---- */
    if (!busy) {
      if (g.interior) {
        const o = interiorOrigin(g.interior);
        for (const s of interiorSpots(g.interior)) {
          if (near(local.x, local.z, o.x + s.x, o.z + s.z, 1.6)) set(`spot-${s.label}`, s.label, () => runSpot(s));
        }
      } else if (local.vehicleId) {
        set('exit-vehicle', 'Sair do veículo', exitVehicle);
      } else {
        // missão: conversar
        if (cur?.step.kind === 'talk') {
          const npc = npcById(cur.step.npc);
          if (npc && near(local.x, local.z, npc.x, npc.z, 4)) {
            const { id, step } = cur;
            set(`talk-${step.id}`, `Conversar com ${npc.name}`, () => openDialogue(step.lines, () => missionStep(id, step.id)));
          }
        }
        // missão: enigma ou minigame no local
        if (cur?.step.kind === 'minigame' && cur.step.game !== 'arcade-runner') set('mg', 'Começar desafio', openStepMinigame);
        // veículos próximos
        for (const v of vehicles.values()) {
          const s = v.buf[v.buf.length - 1];
          if (!s) continue;
          const mine = v.owner === g.save.userId;
          if (near(local.x, local.z, s.x, s.z, 5.5)) {
            if (v.driver && v.driver !== g.save.userId) set(`ride-${v.id}`, 'Entrar como passageiro', () => enterVehicle(v.id));
            else if (mine) set(`car-${v.id}`, 'Entrar no veículo', () => enterVehicle(v.id));
          }
        }
        // portas
        for (const p of POIS) {
          if (p.enterable && interiorFor(p.id) && near(local.x, local.z, p.x, p.z, 4.5)) {
            // condomínio: escolher entre a minha casa e a dos amigos
            if (p.kind === 'home') set(`door-${p.id}`, `Entrar: ${p.name}`, () => { send({ t: 'home:list' }); g.set({ menu: 'homes', homeList: null }); });
            else set(`door-${p.id}`, `Entrar: ${p.name}`, () => enterInterior(p.id));
          }
        }
        // estações (trem e bondinho)
        for (const [route, r] of Object.entries(TRAVEL)) {
          const from = poiById(r.from);
          if (near(local.x, local.z, from.x, from.z, route.endsWith('down') ? 14 : 8)) set(`travel-${route}`, r.label, () => send({ t: 'travel', route: route as TravelRoute }));
        }
        // NPCs (conversa livre)
        for (const n of NPCS) {
          if (near(local.x, local.z, n.x, n.z, 3.5)) set(`npc-${n.id}`, `Falar com ${n.name}`, () => openDialogue([{ speaker: n.id, text: NPC_SMALLTALK[n.id] ?? 'Olá!' }]));
        }
      }
    }

    // atualiza o prompt só quando muda (evita re-render a cada frame)
    const p = prompt as (Prompt & { key: string }) | null;
    const key = p?.key ?? '';
    if (key !== promptKey.current) {
      promptKey.current = key;
      useGame.setState({ prompt: p ? { label: p.label, action: p.action } : null });
    }

    /* ---- avanço automático das etapas espaciais ---- */
    let target: { x: number; z: number } | null = null;
    const collectibles: { x: number; z: number }[] = [];
    if (cur) {
      const { id, step } = cur;
      const prog = g.save.missions[id];
      switch (step.kind) {
        case 'goto':
          target = step;
          if (near(local.x, local.z, step.x, step.z, (step.radius ?? 12) + 1) && throttle(step.id)) missionStep(id, step.id);
          break;
        case 'shelter':
          target = step;
          if (near(local.x, local.z, step.x, step.z, 13) && throttle(step.id)) missionStep(id, step.id);
          break;
        case 'enter': {
          const poi = poiById(step.poi);
          target = poi;
          if (g.interior === step.poi && throttle(step.id)) missionStep(id, step.id);
          break;
        }
        case 'talk': {
          const n = npcById(step.npc);
          if (n) target = n;
          break;
        }
        case 'collect':
          step.items.forEach((it, i) => {
            if (prog.collected.includes(i)) return;
            collectibles.push(it);
            if (!target) target = it;
            if (near(local.x, local.z, it.x, it.z, 3) && throttle(`${step.id}-${i}`)) {
              sfx('pickup');
              g.notify('info', `🔎 ${it.label}`);
              missionStep(id, step.id, { index: i });
            }
          });
          break;
        case 'race': {
          const i = prog.collected.length;
          const cp = step.checkpoints[i];
          if (cp) {
            target = cp;
            if (near(local.x, local.z, cp.x, cp.z, 12) && throttle(`${step.id}-${i}`, 800)) {
              sfx('pickup');
              missionStep(id, step.id, { index: i });
            }
          }
          break;
        }
        case 'deliver': {
          const stage = prog.collected.length;
          const pt = stage === 0 ? step.from : step.to;
          target = pt;
          if (near(local.x, local.z, pt.x, pt.z, 8) && throttle(`${step.id}-${stage}`)) {
            sfx('pickup');
            missionStep(id, step.id, { index: stage === 0 ? 0 : 1 });
          }
          break;
        }
      }
    }
    // trabalhos (entregas)
    const job = jobState.job;
    if (job && !target) {
      const pt = job.stage === 0 ? job.from : job.to;
      target = pt;
      if (near(local.x, local.z, pt.x, pt.z, 6)) {
        if (job.stage === 0) {
          job.stage = 1;
          sfx('pickup');
          g.notify('info', `📦 Pegou a encomenda! Leve até ${job.to.name}`);
        } else if (throttle('job', 2000)) {
          const wait = 30_000 - (Date.now() - job.startedAt);
          if (wait > 0) g.notify('warn', 'O cliente ainda não chegou. Espere alguns segundos!');
          else {
            send({ t: 'job:complete', id: job.id, startedAt: job.startedAt });
            jobState.job = null;
          }
        }
      }
    }
    // destino marcado no mapa tem prioridade (o jogador escolheu ir até lá)
    const wp = g.waypoint;
    if (wp && !g.interior) {
      if (near(local.x, local.z, wp.x, wp.z, 9)) {
        g.set({ waypoint: null });
        sfx('pickup');
        g.notify('success', `📍 Você chegou: ${wp.name}`);
      } else target = wp;
    }
    navTarget.current = target;

    /* ---- marcadores 3D ---- */
    const t = clock.elapsedTime;
    if (beacon.current) {
      beacon.current.visible = !!target && !g.interior;
      if (target) beacon.current.position.set(target.x, 25, target.z);
    }
    if (ringRef.current) {
      ringRef.current.visible = !!target && !g.interior;
      if (target) {
        ringRef.current.position.set(target.x, 0.3 + Math.sin(t * 3) * 0.1, target.z);
        ringRef.current.rotation.z = t;
      }
    }
    if (items.current) {
      items.current.count = g.interior ? 0 : collectibles.length;
      collectibles.forEach((c, i) => {
        tmp.makeRotationY(t * 2).setPosition(c.x, 1.2 + Math.sin(t * 3 + i) * 0.25, c.z);
        items.current.setMatrixAt(i, tmp);
      });
      items.current.instanceMatrix.needsUpdate = true;
      // auréola pulsando e faíscas subindo em volta de cada item
      if (halos.current) {
        halos.current.count = items.current.count;
        collectibles.forEach((c, i) => {
          const s = 1 + Math.sin(t * 4 + i) * 0.15;
          tmp.makeScale(s, s, s).setPosition(c.x, 1.2 + Math.sin(t * 3 + i) * 0.25, c.z);
          halos.current.setMatrixAt(i, tmp);
          if (!g.interior && Math.random() < 0.25 && Math.hypot(c.x - local.x, c.z - local.z) < 60) emitFx('sparkle', c.x, 0.9, c.z, 1);
        });
        halos.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group ref={markers}>
      <mesh ref={beacon} visible={false}>
        <cylinderGeometry args={[0.6, 0.6, 50, 12, 1, true]} />
        <meshBasicMaterial color="#ffd60a" transparent opacity={0.35} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[2.2, 2.8, 32]} />
        <meshBasicMaterial color="#ffd60a" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh ref={items} args={[undefined, undefined, 12]} frustumCulled={false}>
        <octahedronGeometry args={[0.45, 0]} />
        <meshStandardMaterial color="#00f5d4" emissive="#00f5d4" emissiveIntensity={1.2} flatShading />
      </instancedMesh>
      <instancedMesh ref={halos} args={[undefined, undefined, 12]} frustumCulled={false}>
        <sphereGeometry args={[0.85, 16, 12]} />
        <meshBasicMaterial color="#7ffff0" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
      </instancedMesh>
    </group>
  );
}

/** alvo atual do GPS (lido pelo minimapa e pela seta) */
export const navTarget: { current: { x: number; z: number } | null } = { current: null };

/**
 * Jogador local: movimento a pé com controlador de personagem Rapier (colisão, degraus,
 * rampas, pulo, gravidade), direção de veículos (aceleração, frenagem, direção, colisão)
 * e câmera em 3ª/1ª pessoa com colisão contra paredes.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RigidBody, CapsuleCollider, CuboidCollider, useRapier, type RapierRigidBody } from '@react-three/rapier';
import { runSpeed, WALK_SPEED, characterById, vehicleById, BEACH_Z } from '@gbj/shared';
import { useGame, input, local } from '../../state/store';
import { Character } from './Character';
import { shirtLabelFor } from './labels';
import { VehicleModel } from '../vehicles/VehicleModel';
import { emitFx } from '../world/Effects';
import { vehicles, send } from '../net/network';
import { setEngine, sfx } from '../../audio/audio';

const GRAVITY = -24;
const JUMP_V = 8.5;

export const stamina = { value: 100, health: 100 };

export function LocalPlayer() {
  const save = useGame((s) => s.save);
  const vehicleId = useGame((s) => s.vehicle);
  const firstPerson = useGame((s) => s.firstPerson);
  const { world, rapier } = useRapier();
  if (import.meta.env.DEV || import.meta.env.VITE_E2E) Object.assign(window, { __gbjPhys: { world, rapier } });
  const { camera } = useThree();
  const body = useRef<RapierRigidBody>(null!);
  const carBody = useRef<RapierRigidBody>(null!);
  const visual = useRef<THREE.Group>(null!);
  const carVisual = useRef<THREE.Group>(null!);
  const vy = useRef(0);
  const grounded = useRef(true);
  const carSpeed = useRef(0);
  const steer = useRef(0);
  const stepTimer = useRef(0);
  const dustAcc = useRef(0);
  const camPos = useRef(new THREE.Vector3(local.x, local.y + 4, local.z - 6));
  const lastCrash = useRef(0);

  // controladores criados e destruídos no mesmo efeito (seguro com o StrictMode do React)
  const ctrls = useRef<{ walk: ReturnType<typeof world.createCharacterController>; car: ReturnType<typeof world.createCharacterController> } | null>(null);
  useEffect(() => {
    const walk = world.createCharacterController(0.05);
    walk.setUp({ x: 0, y: 1, z: 0 });
    walk.enableAutostep(0.45, 0.25, true);
    walk.enableSnapToGround(0.6);
    walk.setMaxSlopeClimbAngle((55 * Math.PI) / 180);
    walk.setMinSlopeSlideAngle((60 * Math.PI) / 180);
    walk.setApplyImpulsesToDynamicBodies(true);
    const car = world.createCharacterController(0.1);
    car.setUp({ x: 0, y: 1, z: 0 });
    car.enableAutostep(0.35, 0.5, false);
    car.enableSnapToGround(0.8);
    car.setMaxSlopeClimbAngle((40 * Math.PI) / 180);
    ctrls.current = { walk, car };
    return () => {
      ctrls.current = null;
      world.removeCharacterController(walk);
      world.removeCharacterController(car);
    };
  }, [world]);

  const ability = save ? characterById(save.character).ability.id : '';
  const label = useMemo(() => shirtLabelFor(save?.character), [save?.character]);
  const attrs = save?.attributes;

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const st = useGame.getState();
    const b = body.current;
    if (!b || !ctrls.current) return;
    const { walk: controller, car: carController } = ctrls.current;
    const blocked = !!(st.menu || st.dialogue || st.puzzle || st.minigame || st.cutscene);

    // correção vinda do servidor / teletransporte (interiores, trem, bondinho)
    if (local.teleport) {
      const t = local.teleport;
      local.teleport = null;
      b.setNextKinematicTranslation({ x: t.x, y: t.y, z: t.z });
      b.setTranslation({ x: t.x, y: t.y, z: t.z }, true);
      local.x = t.x; local.y = t.y; local.z = t.z;
      vy.current = 0;
      carSpeed.current = 0;
      camPos.current.set(t.x - Math.sin(local.cameraYaw) * 6, t.y + 3, t.z - Math.cos(local.cameraYaw) * 6);
      return;
    }

    // câmera: arraste
    local.cameraYaw -= input.camDX * 0.005 * st.settings.camSensitivity;
    local.cameraPitch = THREE.MathUtils.clamp(local.cameraPitch + input.camDY * 0.004 * st.settings.camSensitivity, -0.3, 1.2);
    input.camDX = 0;
    input.camDY = 0;

    const driving = !!local.vehicleId;
    const mx = blocked ? 0 : input.moveX;
    const my = blocked ? 0 : input.moveY;
    const playerCol = b.collider(0);
    const pos = b.translation();

    if (!driving) {
      playerCol?.setEnabled(true);
      if (carBody.current) carBody.current.setNextKinematicTranslation({ x: 0, y: -500, z: 0 });
      const yaw = local.cameraYaw;
      const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const r = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
      const dir = f.multiplyScalar(my).add(r.multiplyScalar(mx));
      const mag = Math.min(1, dir.length());
      const wantsRun = input.run && stamina.value > 1 && mag > 0.1;
      const speed = mag * (wantsRun ? runSpeed(attrs ?? ({ velocidade: 5 } as any), ability) : WALK_SPEED * (0.5 + mag * 0.6));
      if (mag > 0.01) dir.normalize();
      stamina.value = THREE.MathUtils.clamp(stamina.value + (wantsRun ? -9 : 6) * dt, 0, 100);

      if (grounded.current && input.jump && !blocked) {
        vy.current = JUMP_V;
        grounded.current = false;
        sfx('jump');
      }
      input.jump = false;
      vy.current += GRAVITY * dt;
      const desired = { x: dir.x * speed * dt, y: vy.current * dt, z: dir.z * speed * dt };
      controller.computeColliderMovement(playerCol, desired, undefined, undefined, (c) => c.handle !== carBody.current?.collider(0)?.handle);
      const mv = controller.computedMovement();
      const wasGrounded = grounded.current;
      const fallSpeed = vy.current;
      grounded.current = controller.computedGrounded();
      // poeira ao aterrissar de um pulo
      if (grounded.current && !wasGrounded && fallSpeed < -6) emitFx('dust', pos.x, pos.y - 0.8, pos.z, 10);
      if (grounded.current && vy.current < 0) vy.current = -1;
      const next = { x: pos.x + mv.x, y: pos.y + mv.y, z: pos.z + mv.z };
      if (next.y < -5 && !st.interior) {
        next.y = 3; // caiu do mapa: volta para cima
        vy.current = 0;
      }
      b.setNextKinematicTranslation(next);
      local.x = next.x; local.y = next.y; local.z = next.z;
      local.speed = speed;
      if (mag > 0.05) {
        const target = Math.atan2(dir.x, dir.z);
        let d = target - local.ry;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        local.ry += d * Math.min(1, dt * 12);
      }
      local.anim = !grounded.current ? 'jump' : mag < 0.05 ? (local.anim === 'wave' || local.anim === 'celebrate' ? local.anim : 'idle') : wantsRun ? 'run' : 'walk';
      local.mode = 'foot';
      if (grounded.current && wantsRun) {
        // poeira levantando atrás dos pés ao correr
        dustAcc.current += dt * 14;
        while (dustAcc.current > 1) {
          dustAcc.current -= 1;
          emitFx('dust', next.x - Math.sin(local.ry) * 0.3, next.y - 0.8, next.z - Math.cos(local.ry) * 0.3, 1, { dirX: -Math.sin(local.ry) * 0.6, dirZ: -Math.cos(local.ry) * 0.6 });
        }
      }
      if (grounded.current && mag > 0.1) {
        stepTimer.current -= dt * (wantsRun ? 3 : 2);
        if (stepTimer.current < 0) {
          sfx(local.z > BEACH_Z ? 'stepSand' : 'step');
          stepTimer.current = 1;
        }
      }
      setEngine(false);
      visual.current.visible = !firstPerson;
      carVisual.current.visible = false;
    } else {
      // ----------------------------- direção -----------------------------
      playerCol?.setEnabled(false);
      const rv = vehicles.get(local.vehicleId);
      const def = vehicleById(rv?.model ?? 'car-bolinha')!;
      const amIDriver = !rv || !rv.driver || rv.driver === st.save?.userId;
      local.mode = def.cls === 'moto' ? 'moto' : 'car';
      local.anim = 'drive';
      const cb = carBody.current;
      if (amIDriver && cb) {
        const cp = cb.translation();
        const throttle = my;
        const max = def.maxSpeed * (1 - (rv?.damage ?? 0) / 250);
        let s = carSpeed.current;
        if (throttle > 0.05) s += def.accel * throttle * dt * (s < 0 ? 2.5 : 1);
        else if (throttle < -0.05) s += def.accel * throttle * dt * (s > 0 ? 2.2 : 0.6);
        else s -= Math.sign(s) * Math.min(Math.abs(s), 4 * dt);
        if (input.brake) s -= Math.sign(s) * Math.min(Math.abs(s), 18 * dt);
        s = THREE.MathUtils.clamp(s, -max * 0.35, max);
        steer.current += (mx * (s < 0 ? 1 : 1) - steer.current) * Math.min(1, dt * 8);
        const turn = steer.current * (1.4 + def.handling) * Math.min(1, Math.abs(s) / 6) * Math.sign(s || 1);
        local.ry -= turn * dt;
        vy.current = Math.max(vy.current + GRAVITY * dt, -30);
        const fwd = { x: Math.sin(local.ry), z: Math.cos(local.ry) };
        const desired = { x: fwd.x * s * dt, y: vy.current * dt, z: fwd.z * s * dt };
        const cc = cb.collider(0);
        carController.computeColliderMovement(cc, desired, undefined, undefined, (c) => c.handle !== playerCol?.handle);
        const mv = carController.computedMovement();
        if (carController.computedGrounded()) vy.current = -1;
        const planned = Math.hypot(desired.x, desired.z);
        const actual = Math.hypot(mv.x, mv.z);
        if (planned > 0.05 && actual < planned * 0.5 && Math.abs(s) > 7) {
          const now = performance.now();
          if (now - lastCrash.current > 800) {
            lastCrash.current = now;
            sfx('crash');
            // faíscas no ponto da batida
            emitFx('spark', cp.x + fwd.x * 2.1 * Math.sign(s), cp.y + 0.6, cp.z + fwd.z * 2.1 * Math.sign(s), Math.min(36, 10 + Math.abs(s) * 1.2), { dirX: -fwd.x * Math.sign(s), dirZ: -fwd.z * Math.sign(s) });
            const dmg = Math.min(15, Math.round(Math.abs(s) / 2.5));
            if (rv && !rv.id.startsWith('loaner')) send({ t: 'vehicle:damage', id: rv.id, amount: dmg });
            stamina.health = Math.max(20, stamina.health - dmg);
          }
          s = -s * 0.25;
        } else if (planned > 0.05 && actual < planned * 0.9) s *= 0.97;
        carSpeed.current = s;
        if (Math.abs(s) > 12) {
          dustAcc.current += dt * Math.abs(s) * 0.5;
          while (dustAcc.current > 1) {
            dustAcc.current -= 1;
            const side = Math.random() < 0.5 ? -0.8 : 0.8;
            emitFx('dust', cp.x - fwd.x * 1.6 + fwd.z * side, cp.y + 0.1, cp.z - fwd.z * 1.6 - fwd.x * side, 1, { color: '#bdb5a6' });
          }
        }
        const next = { x: cp.x + mv.x, y: Math.max(cp.y + mv.y, 0.05), z: cp.z + mv.z };
        cb.setNextKinematicTranslation(next);
        cb.setNextKinematicRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), local.ry));
        local.x = next.x; local.y = next.y; local.z = next.z;
        local.speed = s;
        setEngine(true, s, def.cls === 'moto');
        b.setNextKinematicTranslation({ x: next.x, y: next.y + 0.5, z: next.z });
      } else if (rv) {
        // passageiro: acompanha o veículo do amigo
        const last = rv.buf[rv.buf.length - 1];
        if (last) {
          local.x = last.x; local.y = last.y; local.z = last.z; local.ry = last.ry;
          b.setNextKinematicTranslation({ x: last.x, y: last.y + 0.5, z: last.z });
        }
        local.speed = 0;
        setEngine(false);
      }
      visual.current.visible = false;
      carVisual.current.visible = amIDriver && !firstPerson;
    }
    stamina.health = Math.min(100, stamina.health + dt * 2);

    // visual do personagem
    visual.current.position.set(local.x, local.y - 0.85, local.z);
    visual.current.rotation.y = local.ry;
    if (carVisual.current) {
      carVisual.current.position.set(local.x, local.y - 0.05, local.z);
      carVisual.current.rotation.y = local.ry;
    }

    // ----------------------------- câmera -----------------------------
    // (somente no build de testes: permite posicionar a câmera livremente para capturas)
    if (import.meta.env.VITE_E2E && (window as any).__camLock) return;
    const head = new THREE.Vector3(local.x, local.y + (driving ? 1.3 : 0.9), local.z);
    if (firstPerson) {
      const yaw = driving ? local.ry : local.cameraYaw;
      camera.position.set(local.x + Math.sin(local.ry) * (driving ? 0.2 : 0.25), local.y + (driving ? 0.9 : 0.85), local.z + Math.cos(local.ry) * (driving ? 0.2 : 0.25));
      const look = new THREE.Vector3(Math.sin(yaw) * Math.cos(-local.cameraPitch + 0.35), Math.sin(-local.cameraPitch + 0.35), Math.cos(yaw) * Math.cos(-local.cameraPitch + 0.35));
      camera.lookAt(camera.position.clone().add(look));
    } else {
      if (driving && Math.abs(local.speed) > 2 && Math.abs(input.camDX) < 1) {
        // câmera de condução volta para trás do carro
        let d = local.ry - local.cameraYaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        local.cameraYaw += d * Math.min(1, dt * 2.5);
      }
      const dist = driving ? 8 + Math.abs(local.speed) * 0.08 : st.interior ? 3.6 : 5;
      const pitch = driving ? Math.max(0.2, local.cameraPitch * 0.6) : local.cameraPitch;
      const off = new THREE.Vector3(-Math.sin(local.cameraYaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(local.cameraYaw) * Math.cos(pitch)).multiplyScalar(dist);
      let want = head.clone().add(off);
      // colisão da câmera com paredes
      const ray = new rapier.Ray(head, off.clone().normalize());
      const hit = world.castRay(ray, dist, true, undefined, undefined, undefined, undefined, (c) => c.handle !== playerCol?.handle && c.handle !== carBody.current?.collider(0)?.handle);
      if (hit && hit.timeOfImpact < dist) want = head.clone().add(off.normalize().multiplyScalar(Math.max(0.8, hit.timeOfImpact - 0.3)));
      if (!st.interior && want.y < 0.5) want.y = 0.5;
      camPos.current.lerp(want, Math.min(1, dt * 10));
      camera.position.copy(camPos.current);
      camera.lookAt(head);
    }
  });

  const appearance = save?.appearance;
  const rv = vehicleId ? vehicles.get(vehicleId) : undefined;
  const startY = Math.max(save?.position.y ?? 2, 1) + 1;
  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[save?.position.x ?? 70, startY, save?.position.z ?? 160]} ccd>
        <CapsuleCollider args={[0.5, 0.35]} />
      </RigidBody>
      <RigidBody ref={(r) => { carBody.current = r!; carBodyGlobal = r; }} type="kinematicPosition" colliders={false} position={[0, -500, 0]}>
        <CuboidCollider args={[0.9, 0.6, 2.1]} position={[0, 0.65, 0]} />
      </RigidBody>
      <group ref={visual}>{appearance && <Character appearance={appearance} label={label} getAnim={() => local.anim} getSpeed={() => local.speed} />}</group>
      <group ref={carVisual} visible={false}>
        <DrivenCar model={rv?.model} color={rv?.color} wheels={rv?.wheels} damage={rv?.damage ?? 0} getSpeed={() => carSpeed.current} getSteer={() => steer.current} />
      </group>
    </>
  );
}

let carBodyGlobal: RapierRigidBody | null = null;

/** Entra no veículo: posiciona o corpo físico do carro onde ele está estacionado. */
export function enterVehicle(id: string) {
  const v = vehicles.get(id);
  if (!v) return;
  const last = v.buf[v.buf.length - 1];
  local.vehicleId = id;
  if (last) {
    local.ry = last.ry;
    local.cameraYaw = last.ry;
    const p = { x: last.x, y: last.y + 0.1, z: last.z };
    carBodyGlobal?.setTranslation(p, true);
    carBodyGlobal?.setNextKinematicTranslation(p);
    local.x = p.x; local.y = p.y; local.z = p.z;
  }
  useGame.setState({ vehicle: id });
  sfx('door');
  setTimeout(() => sfx('start'), 250);
}

export function exitVehicle() {
  if (!local.vehicleId) return;
  const side = { x: Math.cos(local.ry) * 2.4, z: -Math.sin(local.ry) * 2.4 };
  const id = local.vehicleId;
  local.vehicleId = '';
  local.teleport = { x: local.x + side.x, y: local.y + 1, z: local.z + side.z };
  carBodyGlobal?.setNextKinematicTranslation({ x: 0, y: -500, z: 0 });
  useGame.setState({ vehicle: '' });
  // deixa o carro estacionado onde parou (o servidor guarda a última posição enviada)
  void id;
  sfx('door');
}

function DrivenCar(props: { model?: string; color?: string; wheels?: string; damage: number; getSpeed: () => number; getSteer: () => number }) {
  if (!props.model) return null;
  return <VehicleModel model={props.model} color={props.color ?? '#fff'} wheels={props.wheels ?? 'std'} damage={props.damage} getSpeed={props.getSpeed} getSteer={props.getSteer} />;
}


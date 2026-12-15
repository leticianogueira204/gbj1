/** Veículos do mundo compartilhado (do servidor): renderização interpolada + colisão. */
import { useEffect, useReducer, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider, type RapierRigidBody } from '@react-three/rapier';
import { vehicles, onVehiclesChanged, sample, type RemoteVehicle } from '../net/network';
import { VehicleModel } from './VehicleModel';
import { local, useGame } from '../../state/store';

function WorldVehicle({ v }: { v: RemoteVehicle }) {
  const g = useRef<THREE.Group>(null!);
  const rb = useRef<RapierRigidBody>(null!);
  const speed = useRef(0);
  const last = useRef(new THREE.Vector3());
  const myId = useGame((s) => s.save?.userId);
  useFrame((_, dt) => {
    const mineDriving = local.vehicleId === v.id && (!v.driver || v.driver === myId);
    g.current.visible = !mineDriving;
    if (mineDriving) {
      rb.current?.setNextKinematicTranslation({ x: 0, y: -600, z: 0 });
      return;
    }
    const s = sample(v.buf);
    if (!s) return;
    g.current.position.set(s.x, s.y - 0.05, s.z);
    g.current.rotation.y = s.ry;
    const p = new THREE.Vector3(s.x, s.y, s.z);
    speed.current = p.distanceTo(last.current) / Math.max(dt, 0.001);
    if (speed.current > 60) speed.current = 0;
    last.current.copy(p);
    rb.current?.setNextKinematicTranslation({ x: s.x, y: s.y, z: s.z });
    rb.current?.setNextKinematicRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.ry));
  });
  return (
    <>
      <group ref={g}>
        <VehicleModel model={v.model} color={v.color} wheels={v.wheels} damage={v.damage} getSpeed={() => speed.current} />
      </group>
      <RigidBody ref={rb} type="kinematicPosition" colliders={false} position={[0, -600, 0]}>
        <CuboidCollider args={v.model.startsWith('moto') ? [0.3, 0.6, 1] : [0.9, 0.6, 2.1]} position={[0, 0.65, 0]} />
      </RigidBody>
    </>
  );
}

export function Vehicles() {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { const off = onVehiclesChanged(force); return () => { off(); }; }, []);
  return (
    <>
      {[...vehicles.values()].map((v) => (
        <WorldVehicle key={`${v.id}-${v.color}-${v.wheels}-${v.damage}`} v={v} />
      ))}
    </>
  );
}

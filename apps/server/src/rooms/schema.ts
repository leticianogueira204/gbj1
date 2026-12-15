import { Schema, MapSchema, type } from '@colyseus/schema';

export class PlayerState extends Schema {
  @type('string') id = '';
  @type('string') name = '';
  @type('string') character = 'g';
  @type('string') role = 'player';
  @type('string') appearance = '{}'; // JSON da aparência (muda raramente)
  @type('number') level = 1;
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') z = 0;
  @type('number') ry = 0;
  @type('string') anim = 'idle';
  @type('string') mode = 'foot';
  @type('string') vehicleId = '';
  @type('string') interior = '';
  @type('boolean') online = true;
  @type('string') emoji = '';
}

export class VehicleState extends Schema {
  @type('string') id = '';
  @type('string') model = '';
  @type('string') color = '#ffffff';
  @type('string') wheels = 'std';
  @type('string') owner = '';
  @type('string') driver = '';
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') z = 0;
  @type('number') ry = 0;
  @type('number') damage = 0;
}

export class WorldState extends Schema {
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: VehicleState }) vehicles = new MapSchema<VehicleState>();
  @type('number') timeOfDay = 9; // horas (0-24)
  @type('string') weather = 'sun';
}

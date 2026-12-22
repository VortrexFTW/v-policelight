"use strict";

// ===========================================================================
// Client half of v-policelight. See server.js.
//
// Each lit vehicle gets two opposing red spot lights (the rotating beams) and optionally a red point light (the
// glow around the car). They sit above the roof and turn around the vehicle's up axis every frame.
//
// Those only light up nearby surfaces, so the bulb itself is drawn too: a bright camera-facing sprite on each bulb
// that flares whenever a beam sweeps past the viewer. It isn't affected by world lighting, so it shows in daylight.
//
// Models listed in policeLightFlashModels get a flashing light instead: a red spot light on each of the car's lamps that
// only shines forward, fading on and off without spinning, and a bulb sprite on each lamp that fades with it. A lamp
// either flashes on its own clock, or follows one of the car's own beacon lamps (the game alternates them left/right).
// ===========================================================================

// Placement, relative to the vehicle (metres, along its up/front axes)
let policeLightRoofHeight = 2.3;		// Higher keeps the car body out of the beams (lights aren't blocked by the roof)
let policeLightFrontOffset = 0.0;

// Spin. The angle comes from the clock, not summed frame deltas, so a frame hitch doesn't slow or jerk the spin
let policeLightSpinSpeed = 180.0;		// Degrees per second
let policeLightBeamTilt = -0.1;			// Beam's Y component before normalizing (negative = aim slightly down)
let policeLightBeamCount = 2;			// Beams spread evenly around the circle

// Beams (spot lights). Lighting is per vertex, so a narrow cone jumps from vertex to vertex on big flat walls.
// A wide outer cone fades the edge across more vertices, which sweeps more smoothly.
let policeLightBeamColour = toColour(255, 0, 0, 255);
let policeLightBeamPower = 2.0;
let policeLightBeamNearRange = 0.0;
let policeLightBeamFarRange = 25.0;
let policeLightBeamInnerCone = 10.0;	// Degrees
let policeLightBeamOuterCone = 90.0;	// Degrees

// Glow (point light). Off by default: it's always inside the car's range and nothing blocks it, so it lights the
// interior solid red. If turned on, it sits higher than the beams and stays weak and short so the car gets less of it.
let policeLightGlowEnabled = false;
let policeLightGlowHeight = 3.0;		// Metres above the vehicle
let policeLightGlowColour = toColour(255, 0, 0, 255);
let policeLightGlowPower = 0.5;
let policeLightGlowNearRange = 0.0;
let policeLightGlowFarRange = 4.0;

// Bulb (sprites drawn on the bulb, hidden behind walls and other cars like anything else in the world)
let policeLightBulbEnabled = true;
let policeLightBulbImageFile = "glow.png";		// White with a soft alpha falloff, tinted by the colours below
let policeLightBulbHaloColour = [255, 0, 0];	// Red, green, blue
let policeLightBulbHaloAlpha = 255;
let policeLightBulbHaloSize = 1.4;				// Metres across. The edges are very faint, so it looks smaller
let policeLightBulbCoreColour = [255, 225, 215];	// The white-hot centre
let policeLightBulbCoreAlpha = 255;
let policeLightBulbCoreSize = 0.35;
let policeLightBulbMinBrightness = 0.45;		// While the beams point away from the viewer (0.0 to 1.0)
let policeLightBulbMinScale = 0.6;				// Size while the beams point away, as a fraction of the full size
let policeLightBulbFlashSharpness = 4.0;		// Higher = shorter flash as a beam passes the viewer
let policeLightBulbCameraOffset = 0.3;			// Metres the sprites are pulled towards the camera, so the bulb/roof doesn't cut into them
let policeLightBulbCameraOffsetMax = 0.15;		// ...but never more than this fraction of the distance to the camera
let policeLightBulbGrowDistance = 20.0;			// Past this many metres the sprites grow to stay the same size on screen...
let policeLightBulbGrowMax = 5.0;				// ...up to this many times their normal size
let policeLightBulbFadeStart = 200.0;			// Metres
let policeLightBulbFadeEnd = 250.0;

// The sprites are bigger than the gap to the roof, so from inside the car they'd cut through it and fill the cab with
// red. A vehicle's bulbs aren't drawn while the camera is inside this box around it (metres from the vehicle's position)
let policeLightBulbHideInside = true;
let policeLightBulbInsideWidth = 1.0;			// To each side
let policeLightBulbInsideLength = 2.5;			// To the front and back
let policeLightBulbInsideHeight = 2.0;			// Up from the ground

// Where the bulbs are on each model: [right, up, front] in metres from the vehicle's position. Names are lowercase,
// without the extension and the two digit colour number (polimFor200.i3d -> polimfor2). Use [] for no bulb.
let policeLightBulbModelDataName = "v.policelight.model";	// Entity data with the model name (set by server.js), since the client gets an empty one
let policeLightBulbDefaultPositions = [[0.0, 1.72, 0.0]];
let policeLightBulbPositions = {
	"polimfor2": [[0.0, 1.776, -0.3]],		// Shubert Extra Six Fordor Police 2 (roof beacon)
	"polimtud2": [[0.0, 1.771, -0.05]],			// Shubert Extra Six Tudor Police 2 (roof beacon)
	"poli2": [[0.0, 1.918, -0.1]],				// Shubert Six Police 2 (roof beacon)
	"polcad2": [[0.0, 1.933, -0.3]],			// Lassiter Police 2 (roof beacon)
	"polimfor": [[-0.589, 1.285, 0.447], [0.589, 1.285, 0.447]],	// No roof beacon, so the two lamps by the windshield
	"polimtud": [[-0.571, 1.271, 0.698], [0.571, 1.271, 0.698]],
	"polcad": [[0.0, 1.88, 0.0]],				// No bulbs on these, so just above the roof
	"poli": [[0.0, 1.88, 0.0]],
	"chev": [[0.0, 1.88, 0.0]],
	"fire": [[0.0, 2.02, 0.22]],
};

// Flashing light, for the models listed below instead of the spinning one, shining only forward from a lamp on the car.
// A lamp with no beacon set flashes slowly on its own clock, fading in and out:
let policeLightFlashFadeInTime = 350;		// Milliseconds from off to full brightness
let policeLightFlashOnTime = 250;			// Milliseconds held at full brightness
let policeLightFlashFadeOutTime = 450;		// Milliseconds from full brightness to off
let policeLightFlashOffTime = 450;			// Milliseconds held off before the next flash
// Models whose lamps flash on their own clock with different timing than the above, by model name (like policeLightFlashModels below)
let policeLightFlashModelTimings = {
	"ambulance2": { fadeIn: 150, on: 500, fadeOut: 200, off: 850 },	// Bolt Ambulance 2: each side lit about 0.75s, alternating (see the lamps' phase)
	"paddywagon": { fadeIn: 150, on: 500, fadeOut: 200, off: 850 },	// Bolt Paddywagon: the same as the ambulance
	"fire": { fadeIn: 100, on: 350, fadeOut: 150, off: 600 },			// Bolt Firetruck: each side lit about 0.5s, alternating
};
// A lamp with a beacon set follows that beacon lamp of the vehicle (vehicle.beaconLeft/beaconRight), fading to it:
let policeLightFlashBeaconFadeInTime = 100;		// Milliseconds from off to full brightness once the beacon lights up
let policeLightFlashBeaconFadeOutTime = 200;	// Milliseconds from full brightness to off once the beacon goes out
let policeLightFlashBeaconFallbackTime = 500;	// Older clients can't read the beacons: milliseconds each side is lit, alternating
let policeLightFlashBeamColour = toColour(255, 0, 0, 255);
let policeLightFlashBeamPower = 3.0;		// At full brightness
let policeLightFlashBeamNearRange = 0.0;
let policeLightFlashBeamFarRange = 30.0;
let policeLightFlashBeamInnerCone = 15.0;	// Degrees
let policeLightFlashBeamOuterCone = 50.0;	// Degrees. Under 180 keeps it from lighting anything beside or behind the car
let policeLightFlashBeamTilt = -0.05;		// Beam's up component before normalizing (negative = aim slightly down)
let policeLightFlashBeamMinBrightness = 0.02;	// Below this the spot light is switched off instead of dimmed
let policeLightFlashBulbHaloSize = 0.7;		// Metres across, at full brightness. Smaller than the roof bulb, it's a small lamp
let policeLightFlashBulbCoreSize = 0.18;
let policeLightFlashBulbMinScale = 0.5;		// Size while fading, as a fraction of the full size at full brightness
let policeLightFlashBulbRearBrightness = 0.25;	// Brightness seen from behind the lamp, as a fraction of seen from the front

// Models with the flashing light, and their lamps. Each lamp gets its own light and bulb:
//   position   [right, up, front] in metres from the vehicle's position. The light starts there, so put it just in front
//              of the lamp's glass to keep the car's own body out of the beam
//   beacon     "left" or "right" to follow that beacon lamp of the vehicle, or null to flash on its own clock
//   phase      Only for lamps on their own clock: how far into the flash cycle this lamp is (0.0 to 1.0). Lamps 0.5 apart
//              take turns, back and forth. Optional, 0.0 when left out
// Names are lowercase, without the extension and the two digit colour number, like policeLightBulbPositions below.
let policeLightFlashModels = {
	"chev2": [	// Shubert Six Detective (custom model, ignored if your server doesn't have it), the lamp under the left headlight
		{ position: [-0.483, 0.802, 1.95], beacon: null },
	],
	"hudfor2": [	// Guardian Terraplane Fordor Detective (custom model, ignored if your server doesn't have it), no lamp for it on the model, so from the middle of the grille
		{ position: [0.0, 0.8, 2.23], beacon: null },
	],
	"hudcou2": [	// Guardian Terraplane Coupe Detective (custom model, ignored if your server doesn't have it), no lamp for it on the model, so from the middle of the grille
		{ position: [0.0, 0.8, 2.39], beacon: null },
	],
	"ambulance2": [	// Bolt Ambulance 2 (custom model, ignored if your server doesn't have it), the beacon lamps by the side windows, taking turns (timing in policeLightFlashModelTimings)
		{ position: [-0.766, 1.463, 0.63], beacon: null, phase: 0.0 },
		{ position: [0.767, 1.463, 0.63], beacon: null, phase: 0.5 },
	],
	"paddywagon": [	// Bolt Paddywagon (custom model, ignored if your server doesn't have it), the beacon lamps by the side windows, taking turns (timing in policeLightFlashModelTimings)
		{ position: [-0.766, 1.463, 0.63], beacon: null, phase: 0.0 },
		{ position: [0.767, 1.463, 0.63], beacon: null, phase: 0.5 },
	],
	"fire": [	// Bolt Firetruck, its two beacon lamps on the front of the cab, taking turns (timing in policeLightFlashModelTimings)
		{ position: [-0.612, 1.16, 1.45], beacon: null, phase: 0.0 },
		{ position: [0.62, 1.16, 1.45], beacon: null, phase: 0.5 },
	],
};

// ===========================================================================

let policeLights = {};	// vehicleId -> { beams: [light], glow: light or null }
let policeLightBulbImage = null;
let policeLightBulbCache = {};	// vehicleId -> bulb positions, once the model name data is known (saves a regex every frame)
let policeLightLastProcessTicks = null;	// For the beacon-following lamps' fades

// ===========================================================================

function policeLightCreateSet(flashLamps) {
	let set = { beams: [], glow: null, flashLamps: flashLamps, lampBrightness: [] };

	// Flashing light: a forward spot light on each lamp
	if (flashLamps != null) {
		for (let i = 0; i < flashLamps.length; i++) {
			let beam = mafia.createLight(LIGHT_SPOT, new Vec3(0.0, 0.0, 0.0));
			beam.colour = policeLightFlashBeamColour;
			beam.power = policeLightFlashBeamPower;
			beam.setRange(policeLightFlashBeamNearRange, policeLightFlashBeamFarRange);
			beam.setCone(policeLightFlashBeamInnerCone, policeLightFlashBeamOuterCone);
			beam.enabled = false;
			set.beams.push(beam);
			set.lampBrightness.push(0.0);
		}
		return set;
	}

	for (let i = 0; i < policeLightBeamCount; i++) {
		let beam = mafia.createLight(LIGHT_SPOT, new Vec3(0.0, 0.0, 0.0));
		beam.colour = policeLightBeamColour;
		beam.power = policeLightBeamPower;
		beam.setRange(policeLightBeamNearRange, policeLightBeamFarRange);
		beam.setCone(policeLightBeamInnerCone, policeLightBeamOuterCone);
		beam.enabled = false;	// Turned on once it's been placed on a streamed-in vehicle
		set.beams.push(beam);
	}

	if (policeLightGlowEnabled) {
		set.glow = mafia.createLight(LIGHT_POINT, new Vec3(0.0, 0.0, 0.0));
		set.glow.colour = policeLightGlowColour;
		set.glow.power = policeLightGlowPower;
		set.glow.setRange(policeLightGlowNearRange, policeLightGlowFarRange);
		set.glow.enabled = false;
	}

	return set;
}

// ===========================================================================

function policeLightDestroySet(set) {
	set.beams.forEach(beam => destroyElement(beam));
	if (set.glow != null) {
		destroyElement(set.glow);
	}
}

// ===========================================================================

function policeLightSetEnabled(set, enabled) {
	set.beams.forEach(beam => {
		if (beam.enabled != enabled) {
			beam.enabled = enabled;
		}
	});
	if (set.glow != null && set.glow.enabled != enabled) {
		set.glow.enabled = enabled;
	}
}

// ===========================================================================

// Brightness of a flashing light right now, 0.0 to 1.0. From the clock, so every client flashes together.
// timing is { fadeIn, on, fadeOut, off } in milliseconds (the policeLightFlash*Time values when null), phase 0.0 to 1.0
function policeLightGetFlashBrightness(timing = null, phase = 0.0) {
	let fadeIn = (timing != null) ? timing.fadeIn : policeLightFlashFadeInTime;
	let on = (timing != null) ? timing.on : policeLightFlashOnTime;
	let fadeOut = (timing != null) ? timing.fadeOut : policeLightFlashFadeOutTime;
	let off = (timing != null) ? timing.off : policeLightFlashOffTime;
	let period = fadeIn + on + fadeOut + off;
	if (period <= 0) {
		return 1.0;
	}

	let time = (sdl.ticks + Math.round(phase * period)) % period;
	let fade = 0.0;
	if (time < fadeIn) {
		fade = time / fadeIn;
	} else if ((time -= fadeIn) < on) {
		return 1.0;
	} else if ((time -= on) < fadeOut) {
		fade = 1.0 - time / fadeOut;
	} else {
		return 0.0;
	}

	return fade * fade * (3.0 - 2.0 * fade);	// Smoothstep, so it eases in and out instead of ramping linearly
}

// ===========================================================================

// Which lights a vehicle gets: the flashing light's lamps for models in policeLightFlashModels, otherwise null
// (spinning light). Undefined while the model name isn't known yet
function policeLightGetFlashLamps(vehicle) {
	let modelName = policeLightGetModelName(vehicle);
	if (modelName == null) {
		return undefined;
	}

	return policeLightFlashModels[modelName] || null;
}

// ===========================================================================

// The vehicle's model name the way the config tables use it (polimFor200.i3d -> polimfor2), or null if not known yet
function policeLightGetModelName(vehicle) {
	let modelData = vehicle.getData(policeLightBulbModelDataName);
	let modelName = modelData || vehicle.modelIndex || "";
	if (modelName == "") {
		return null;
	}

	return String(modelName).toLowerCase().replace(/(\d\d)?(\.i3d|\.4ds)?$/, "");
}

// ===========================================================================

// Moves each flashing lamp's brightness on by elapsed milliseconds: towards its beacon lamp's state, or to the clock
function policeLightUpdateFlashBrightness(set, vehicle, flashBrightness, elapsed) {
	let canReadBeacons = (typeof vehicle.beaconLeft != "undefined" && typeof vehicle.beaconRight != "undefined");

	// The model's own timing, looked up once
	if (typeof set.flashTiming == "undefined") {
		let modelName = policeLightGetModelName(vehicle);
		set.flashTiming = (modelName != null) ? (policeLightFlashModelTimings[modelName] || null) : null;
	}

	for (let i = 0; i < set.flashLamps.length; i++) {
		let beacon = set.flashLamps[i].beacon;
		if (beacon != "left" && beacon != "right") {
			let phase = set.flashLamps[i].phase || 0.0;
			set.lampBrightness[i] = (set.flashTiming == null && phase == 0.0) ? flashBrightness : policeLightGetFlashBrightness(set.flashTiming, phase);
			continue;
		}

		let lit = false;
		if (canReadBeacons) {
			lit = (beacon == "left") ? vehicle.beaconLeft : vehicle.beaconRight;
		} else {
			let side = Math.floor(sdl.ticks / Math.max(policeLightFlashBeaconFallbackTime, 1)) % 2;
			lit = (side == ((beacon == "left") ? 0 : 1));
		}

		let brightness = set.lampBrightness[i];
		if (lit) {
			brightness += (policeLightFlashBeaconFadeInTime > 0) ? elapsed / policeLightFlashBeaconFadeInTime : 1.0;
		} else {
			brightness -= (policeLightFlashBeaconFadeOutTime > 0) ? elapsed / policeLightFlashBeaconFadeOutTime : 1.0;
		}
		set.lampBrightness[i] = Math.min(Math.max(brightness, 0.0), 1.0);
	}
}

// ===========================================================================

function policeLightUpdateSet(set, vehicle, spinAngle) {

	let pos = vehicle.position;
	let up = vehicle.rotationUp;
	let front = vehicle.rotationFront;
	let right = vehicle.rotationRight;

	if (set.flashLamps != null) {
		let dir = new Vec3(
			front.x + up.x * policeLightFlashBeamTilt,
			front.y + up.y * policeLightFlashBeamTilt,
			front.z + up.z * policeLightFlashBeamTilt
		);

		for (let i = 0; i < set.flashLamps.length; i++) {
			let lamp = set.flashLamps[i].position;
			let beam = set.beams[i];
			beam.position = new Vec3(
				pos.x + right.x * lamp[0] + up.x * lamp[1] + front.x * lamp[2],
				pos.y + right.y * lamp[0] + up.y * lamp[1] + front.y * lamp[2],
				pos.z + right.z * lamp[0] + up.z * lamp[1] + front.z * lamp[2]
			);
			beam.direction = dir;
			beam.power = policeLightFlashBeamPower * set.lampBrightness[i];

			let enabled = (set.lampBrightness[i] >= policeLightFlashBeamMinBrightness);
			if (beam.enabled != enabled) {
				beam.enabled = enabled;
			}
		}
		return;
	}

	let lightPos = new Vec3(
		pos.x + up.x * policeLightRoofHeight + front.x * policeLightFrontOffset,
		pos.y + up.y * policeLightRoofHeight + front.y * policeLightFrontOffset,
		pos.z + up.z * policeLightRoofHeight + front.z * policeLightFrontOffset
	);

	for (let i = 0; i < set.beams.length; i++) {
		let angle = (spinAngle + (360.0 / set.beams.length) * i) * Math.PI / 180.0;
		let c = Math.cos(angle);
		let s = Math.sin(angle);

		// Turn around the vehicle's up axis, then tilt the beam down a little
		let dir = new Vec3(
			front.x * c + right.x * s + up.x * policeLightBeamTilt,
			front.y * c + right.y * s + up.y * policeLightBeamTilt,
			front.z * c + right.z * s + up.z * policeLightBeamTilt
		);

		set.beams[i].position = lightPos;
		set.beams[i].direction = dir;
	}

	if (set.glow != null) {
		set.glow.position = new Vec3(
			pos.x + up.x * policeLightGlowHeight,
			pos.y + up.y * policeLightGlowHeight,
			pos.z + up.z * policeLightGlowHeight
		);
	}
}

// ===========================================================================

addNetworkHandler("v.policelight.set", function (vehicleId, enabled) {
	let set = policeLights[vehicleId];

	if (enabled && set == null) {
		let vehicle = getElementFromId(vehicleId);
		let flashLamps = (vehicle != null) ? policeLightGetFlashLamps(vehicle) : undefined;
		policeLights[vehicleId] = policeLightCreateSet(flashLamps);
		policeLights[vehicleId].styleKnown = (flashLamps !== undefined);
	} else if (!enabled && set != null) {
		policeLightDestroySet(set);
		delete policeLights[vehicleId];
		delete policeLightBulbCache[vehicleId];
	}
});

// ===========================================================================

addEventHandler("OnProcess", function (event, deltaTime) {
	let spinAngle = (sdl.ticks / 1000.0 * policeLightSpinSpeed) % 360.0;
	let flashBrightness = policeLightGetFlashBrightness();
	let elapsed = (policeLightLastProcessTicks != null) ? Math.max(sdl.ticks - policeLightLastProcessTicks, 0) : 0;
	policeLightLastProcessTicks = sdl.ticks;

	for (let vehicleId in policeLights) {
		let set = policeLights[vehicleId];
		let vehicle = getElementFromId(Number(vehicleId));

		// Not streamed in here: keep the lights but switch them off
		if (vehicle == null) {
			policeLightSetEnabled(set, false);
			continue;
		}

		// The model name can arrive after the light was turned on. Once it's known, rebuild the lights if they're the wrong kind
		if (!set.styleKnown) {
			let flashLamps = policeLightGetFlashLamps(vehicle);
			if (flashLamps !== undefined) {
				if (flashLamps != set.flashLamps) {
					policeLightDestroySet(set);
					set = policeLights[vehicleId] = policeLightCreateSet(flashLamps);
					delete policeLightBulbCache[vehicleId];
				}
				set.styleKnown = true;
			}
		}

		// Flashing lights switch each lamp's beam on and off themselves, by its brightness
		if (set.flashLamps != null) {
			policeLightUpdateFlashBrightness(set, vehicle, flashBrightness, elapsed);
			policeLightUpdateSet(set, vehicle, spinAngle);
			continue;
		}

		policeLightUpdateSet(set, vehicle, spinAngle);
		policeLightSetEnabled(set, true);
	}
});

// ===========================================================================

// Draws the bulbs. 3D drawing only works in this event
addEventHandler("OnRenderEffects", function (event) {
	if (policeLightBulbImage == null) {
		return;
	}

	// No lights on, so don't touch the camera at all
	let hasLights = false;
	for (let vehicleId in policeLights) {
		hasLights = true;
		break;
	}

	if (!hasLights) {
		return;
	}

	if(game.camera == null) {
		return;
	}

	let cameraPos = null;
	try {
		cameraPos = game.camera.framePosition;
	} catch (error) {
		return;	// MafiaC throws "No camera" while a scene loads
	}

	let spinAngle = (sdl.ticks / 1000.0 * policeLightSpinSpeed) % 360.0;	// Same as the beams

	for (let vehicleId in policeLights) {
		let vehicle = getElementFromId(Number(vehicleId));
		if (vehicle == null) {
			continue;
		}

		let set = policeLights[vehicleId];
		let flashing = (set.flashLamps != null);

		let bulbs = policeLightBulbCache[vehicleId];
		if (bulbs == null) {
			let modelName = policeLightGetModelName(vehicle);
			if (flashing) {
				bulbs = set.flashLamps.map(lamp => lamp.position);
			} else {
				bulbs = policeLightBulbPositions[modelName || ""] || policeLightBulbDefaultPositions;
			}

			// Only kept once the model name is set, it can arrive after the lights are turned on
			if (modelName != null && set.styleKnown) {
				policeLightBulbCache[vehicleId] = bulbs;
			}
		}

		let pos = vehicle.position;
		let up = vehicle.rotationUp;
		let front = vehicle.rotationFront;
		let right = vehicle.rotationRight;

		// Camera inside this vehicle (first person, driver or passenger)
		if (policeLightBulbHideInside) {
			let camX = cameraPos.x - pos.x;
			let camY = cameraPos.y - pos.y;
			let camZ = cameraPos.z - pos.z;
			let camUp = camX * up.x + camY * up.y + camZ * up.z;
			if (Math.abs(camX * right.x + camY * right.y + camZ * right.z) < policeLightBulbInsideWidth
				&& Math.abs(camX * front.x + camY * front.y + camZ * front.z) < policeLightBulbInsideLength
				&& camUp > 0.0 && camUp < policeLightBulbInsideHeight) {
				continue;
			}
		}

		for (let i = 0; i < bulbs.length; i++) {
			let lampBrightness = flashing ? set.lampBrightness[i] : 1.0;
			if (lampBrightness <= 0.0) {
				continue;
			}

			let x = pos.x + right.x * bulbs[i][0] + up.x * bulbs[i][1] + front.x * bulbs[i][2];
			let y = pos.y + right.y * bulbs[i][0] + up.y * bulbs[i][1] + front.y * bulbs[i][2];
			let z = pos.z + right.z * bulbs[i][0] + up.z * bulbs[i][1] + front.z * bulbs[i][2];

			// Direction from the bulb to the camera
			let dirX = cameraPos.x - x;
			let dirY = cameraPos.y - y;
			let dirZ = cameraPos.z - z;
			let distance = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ);
			if (distance < 0.1 || distance >= policeLightBulbFadeEnd) {
				continue;
			}
			dirX /= distance;
			dirY /= distance;
			dirZ /= distance;

			// How directly the closest beam points at the viewer, around the vehicle's up axis
			let viewerAngle = Math.atan2(
				dirX * right.x + dirY * right.y + dirZ * right.z,
				dirX * front.x + dirY * front.y + dirZ * front.z
			);
			let brightness = 1.0;
			let scale = 1.0;
			let haloSize = policeLightBulbHaloSize;
			let coreSize = policeLightBulbCoreSize;
			if (flashing) {
				// Fades with the flash, and is dimmer from behind since the lamp only shines forward
				let facingFront = Math.max(Math.cos(viewerAngle), 0.0);
				brightness = lampBrightness * (policeLightFlashBulbRearBrightness + (1.0 - policeLightFlashBulbRearBrightness) * facingFront);
				scale = policeLightFlashBulbMinScale + (1.0 - policeLightFlashBulbMinScale) * lampBrightness;
				haloSize = policeLightFlashBulbHaloSize;
				coreSize = policeLightFlashBulbCoreSize;
			} else {
				let facing = 0.0;
				for (let j = 0; j < policeLightBeamCount; j++) {
					let beamAngle = (spinAngle + (360.0 / policeLightBeamCount) * j) * Math.PI / 180.0;
					facing = Math.max(facing, Math.cos(beamAngle - viewerAngle));
				}
				let flash = Math.pow(facing, policeLightBulbFlashSharpness);
				brightness = policeLightBulbMinBrightness + (1.0 - policeLightBulbMinBrightness) * flash;
				scale = policeLightBulbMinScale + (1.0 - policeLightBulbMinScale) * flash;
			}

			if (distance > policeLightBulbFadeStart) {
				brightness *= (policeLightBulbFadeEnd - distance) / (policeLightBulbFadeEnd - policeLightBulbFadeStart);
			}
			scale *= Math.min(Math.max(distance / policeLightBulbGrowDistance, 1.0), policeLightBulbGrowMax);

			let cameraOffset = Math.min(policeLightBulbCameraOffset, distance * policeLightBulbCameraOffsetMax);
			x += dirX * cameraOffset;
			y += dirY * cameraOffset;
			z += dirZ * cameraOffset;

			// Sprite axes facing the camera: right = world up x direction, up = direction x right
			let flat = Math.max(Math.sqrt(dirX * dirX + dirZ * dirZ), 0.001);
			let rightX = dirZ / flat;
			let rightZ = -dirX / flat;
			let upX = dirY * rightZ;
			let upY = dirZ * rightX - dirX * rightZ;
			let upZ = -dirY * rightX;

			let half = haloSize * scale / 2.0;
			let colour = toColour(policeLightBulbHaloColour[0], policeLightBulbHaloColour[1], policeLightBulbHaloColour[2], Math.round(policeLightBulbHaloAlpha * brightness));
			graphics.drawQuad3D(
				policeLightBulbImage,
				new Vec3(x + (upX - rightX) * half, y + upY * half, z + (upZ - rightZ) * half),
				new Vec3(x + (upX + rightX) * half, y + upY * half, z + (upZ + rightZ) * half),
				new Vec3(x - (upX + rightX) * half, y - upY * half, z - (upZ + rightZ) * half),
				new Vec3(x + (rightX - upX) * half, y - upY * half, z + (rightZ - upZ) * half),
				colour, colour, colour, colour
			);

			half = coreSize * scale / 2.0;
			colour = toColour(policeLightBulbCoreColour[0], policeLightBulbCoreColour[1], policeLightBulbCoreColour[2], Math.round(policeLightBulbCoreAlpha * brightness));
			graphics.drawQuad3D(
				policeLightBulbImage,
				new Vec3(x + (upX - rightX) * half, y + upY * half, z + (upZ - rightZ) * half),
				new Vec3(x + (upX + rightX) * half, y + upY * half, z + (upZ + rightZ) * half),
				new Vec3(x - (upX + rightX) * half, y - upY * half, z - (upZ + rightZ) * half),
				new Vec3(x + (rightX - upX) * half, y - upY * half, z + (rightZ - upZ) * half),
				colour, colour, colour, colour
			);
		}
	}
});

// ===========================================================================

bindEventHandler("OnResourceReady", thisResource, function (event, resource) {
	// Older clients can't draw images in the world, so they only get the lights
	if (policeLightBulbEnabled && typeof graphics.drawQuad3D == "function") {
		let file = openFile(policeLightBulbImageFile);
		if (file != null) {
			policeLightBulbImage = graphics.loadPNG(file);
			file.close();
		}

		if (policeLightBulbImage == null) {
			console.log(`[${thisResource.name}] Failed to load ${policeLightBulbImageFile}`);
		}
	}

	triggerNetworkEvent("v.policelight.request");
});

// ===========================================================================

bindEventHandler("OnResourceStop", thisResource, function (event, resource) {
	for (let vehicleId in policeLights) {
		policeLightDestroySet(policeLights[vehicleId]);
	}
	policeLights = {};
});

// ===========================================================================

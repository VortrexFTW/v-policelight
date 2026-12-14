"use strict";

// ===========================================================================
// Client half of v-policelight. See server.js.
//
// Each lit vehicle gets two opposing red spot lights (the rotating beams) and optionally a red point light (the
// glow around the car). They sit above the roof and turn around the vehicle's up axis every frame.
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
let policeLightBeamPower = 4.0;
let policeLightBeamNearRange = 0.0;
let policeLightBeamFarRange = 25.0;
let policeLightBeamInnerCone = 10.0;	// Degrees
let policeLightBeamOuterCone = 50.0;	// Degrees

// Glow (point light). Off by default: it's always inside the car's range and nothing blocks it, so it lights the
// interior solid red. If turned on, it sits higher than the beams and stays weak and short so the car gets less of it.
let policeLightGlowEnabled = false;
let policeLightGlowHeight = 3.0;		// Metres above the vehicle
let policeLightGlowColour = toColour(255, 0, 0, 255);
let policeLightGlowPower = 0.5;
let policeLightGlowNearRange = 0.0;
let policeLightGlowFarRange = 4.0;

// ===========================================================================

let policeLights = {};	// vehicleId -> { beams: [light], glow: light or null }

// ===========================================================================

function policeLightCreateSet() {
	let set = { beams: [], glow: null };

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

function policeLightUpdateSet(set, vehicle, spinAngle) {

	let pos = vehicle.position;
	let up = vehicle.rotationUp;
	let front = vehicle.rotationFront;
	let right = vehicle.rotationRight;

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
		policeLights[vehicleId] = policeLightCreateSet();
	} else if (!enabled && set != null) {
		policeLightDestroySet(set);
		delete policeLights[vehicleId];
	}
});

// ===========================================================================

addEventHandler("OnProcess", function (event, deltaTime) {
	let spinAngle = (sdl.ticks / 1000.0 * policeLightSpinSpeed) % 360.0;

	for (let vehicleId in policeLights) {
		let set = policeLights[vehicleId];
		let vehicle = getElementFromId(Number(vehicleId));

		// Not streamed in here: keep the lights but switch them off
		if (vehicle == null) {
			policeLightSetEnabled(set, false);
			continue;
		}

		policeLightUpdateSet(set, vehicle, spinAngle);
		policeLightSetEnabled(set, true);
	}
});

// ===========================================================================

bindEventHandler("OnResourceReady", thisResource, function (event, resource) {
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

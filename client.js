"use strict";

// ===========================================================================
// Client half of v-policelight. See server.js.
//
// Each lit vehicle gets two opposing red spot lights (the rotating beams) and optionally a red point light (the
// glow around the car). They sit above the roof and turn around the vehicle's up axis every frame.
//
// Those only light up nearby surfaces, so the bulb itself is drawn too: a bright camera-facing sprite on each bulb
// that flares whenever a beam sweeps past the viewer. It isn't affected by world lighting, so it shows in daylight.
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
let policeLightBulbModelDataName = "v.siren.model";	// Entity data with the model name (set by crp-siren), since the client gets an empty one
let policeLightBulbDefaultPositions = [[0.0, 1.72, 0.0]];
let policeLightBulbPositions = {
	"polimfor2": [[0.0, 1.703, -0.014]],		// Shubert Extra Six Fordor Police 2 (roof beacon)
	"polimtud2": [[0.0, 1.713, 0.222]],			// Shubert Extra Six Tudor Police 2 (roof beacon)
	"polimfor": [[-0.589, 1.285, 0.447], [0.589, 1.285, 0.447]],	// No roof beacon, so the two lamps by the windshield
	"polimtud": [[-0.571, 1.271, 0.698], [0.571, 1.271, 0.698]],
	"polcad": [[0.0, 1.88, 0.0]],				// No bulbs on these, so just above the roof
	"poli": [[0.0, 1.88, 0.0]],
	"chev": [[0.0, 1.88, 0.0]],
	"fire": [[0.0, 2.02, 0.22]],
};

// ===========================================================================

let policeLights = {};	// vehicleId -> { beams: [light], glow: light or null }
let policeLightBulbImage = null;
let policeLightBulbCache = {};	// vehicleId -> bulb positions, once the model name data is known (saves a regex every frame)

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
		delete policeLightBulbCache[vehicleId];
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

	let cameraPos = game.camera.framePosition;
	let spinAngle = (sdl.ticks / 1000.0 * policeLightSpinSpeed) % 360.0;	// Same as the beams

	for (let vehicleId in policeLights) {
		let vehicle = getElementFromId(Number(vehicleId));
		if (vehicle == null) {
			continue;
		}

		let bulbs = policeLightBulbCache[vehicleId];
		if (bulbs == null) {
			let modelData = vehicle.getData(policeLightBulbModelDataName);
			let modelName = modelData || vehicle.modelIndex || "";
			bulbs = policeLightBulbPositions[String(modelName).toLowerCase().replace(/(\d\d)?(\.i3d|\.4ds)?$/, "")] || policeLightBulbDefaultPositions;

			// Only kept once the model name is set, it can arrive after the lights are turned on
			if (modelData) {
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
			let facing = 0.0;
			for (let j = 0; j < policeLightBeamCount; j++) {
				let beamAngle = (spinAngle + (360.0 / policeLightBeamCount) * j) * Math.PI / 180.0;
				facing = Math.max(facing, Math.cos(beamAngle - viewerAngle));
			}
			let flash = Math.pow(facing, policeLightBulbFlashSharpness);

			let brightness = policeLightBulbMinBrightness + (1.0 - policeLightBulbMinBrightness) * flash;
			if (distance > policeLightBulbFadeStart) {
				brightness *= (policeLightBulbFadeEnd - distance) / (policeLightBulbFadeEnd - policeLightBulbFadeStart);
			}

			let scale = policeLightBulbMinScale + (1.0 - policeLightBulbMinScale) * flash;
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

			let half = policeLightBulbHaloSize * scale / 2.0;
			let colour = toColour(policeLightBulbHaloColour[0], policeLightBulbHaloColour[1], policeLightBulbHaloColour[2], Math.round(policeLightBulbHaloAlpha * brightness));
			graphics.drawQuad3D(
				policeLightBulbImage,
				new Vec3(x + (upX - rightX) * half, y + upY * half, z + (upZ - rightZ) * half),
				new Vec3(x + (upX + rightX) * half, y + upY * half, z + (upZ + rightZ) * half),
				new Vec3(x - (upX + rightX) * half, y - upY * half, z - (upZ + rightZ) * half),
				new Vec3(x + (rightX - upX) * half, y - upY * half, z + (rightZ - upZ) * half),
				colour, colour, colour, colour
			);

			half = policeLightBulbCoreSize * scale / 2.0;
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

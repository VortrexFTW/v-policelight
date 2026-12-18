"use strict";

// ===========================================================================
// Spinning red police light on the roof of a vehicle, using mafia.createLight (client-side lights).
// The server only tracks which vehicles have a light on. Every client builds and spins the light itself.
//
// There is no command. Other resources turn lights on and off with the setEnabled/isEnabled exports.
// ===========================================================================

let policeLightVehicles = [];	// Vehicle element IDs with the light on

// ===========================================================================

// Turns the light on a vehicle on or off for everybody
exportFunction("setEnabled", (vehicle, state) => {
	if (vehicle == null) {
		return false;
	}

	let enabled = !!state;
	let index = policeLightVehicles.indexOf(vehicle.id);
	if (enabled == (index != -1)) {
		return true;
	}

	if (enabled) {
		policeLightVehicles.push(vehicle.id);
	} else {
		policeLightVehicles.splice(index, 1);
	}

	triggerNetworkEvent("v.policelight.set", null, vehicle.id, enabled);
	return true;
});

// ===========================================================================

exportFunction("isEnabled", (vehicle) => {
	return vehicle != null && policeLightVehicles.indexOf(vehicle.id) != -1;
});

// ===========================================================================

// A client that just loaded the resource asks for the current list
addNetworkHandler("v.policelight.request", (client) => {
	policeLightVehicles.forEach(vehicleId => triggerNetworkEvent("v.policelight.set", client, vehicleId, true));
});

// ===========================================================================

addEventHandler("OnElementDestroy", (event, element) => {
	let index = policeLightVehicles.indexOf(element.id);
	if (index != -1) {
		policeLightVehicles.splice(index, 1);
		triggerNetworkEvent("v.policelight.set", null, element.id, false);
	}
});

// ===========================================================================

bindEventHandler("OnResourceStop", thisResource, (event, resource) => {
	policeLightVehicles = [];
});

// ===========================================================================

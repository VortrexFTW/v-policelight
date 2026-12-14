"use strict";

// ===========================================================================
// Spinning red police light on the roof of a vehicle, using mafia.createLight (client-side lights).
// The server only tracks which vehicles have a light on. Every client builds and spins the light itself.
//
// /policelight   Toggle the light on the vehicle you're in
// ===========================================================================

let policeLightCommand = "policelight";
let policeLightOnText = "Police light ON";
let policeLightOffText = "Police light OFF";
let policeLightNoVehicleText = "You need to be in a vehicle";
let policeLightColour = COLOUR_YELLOW;
let policeLightErrorColour = COLOUR_RED;

// ===========================================================================

let policeLightVehicles = [];	// Vehicle element IDs with the light on

// ===========================================================================

addCommandHandler(policeLightCommand, (command, params, client) => {
	if (client.player == null || client.player.vehicle == null) {
		messageClient(policeLightNoVehicleText, client, policeLightErrorColour);
		return false;
	}

	let vehicleId = client.player.vehicle.id;
	let index = policeLightVehicles.indexOf(vehicleId);
	let enabled = (index == -1);

	if (enabled) {
		policeLightVehicles.push(vehicleId);
	} else {
		policeLightVehicles.splice(index, 1);
	}

	triggerNetworkEvent("v.policelight.set", null, vehicleId, enabled);
	messageClient(enabled ? policeLightOnText : policeLightOffText, client, policeLightColour);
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

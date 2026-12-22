# v-policelight
## Spinning red police light on a vehicle's roof

**Note: This resource is for Mafia Connected (Mafia 1). It uses `mafia.createLight` on the client.**

### Instructions
* Put the `v-policelight` resource into your server `resources` folder
* Add the `v-policelight` resource to your server config and start the server
* Turn lights on and off from another server script with the exports below (there is no command)

### Exports (server)
* `setEnabled(vehicle, state, modelName)` = turn the light on a vehicle on or off for everybody. `modelName` is optional (like `"polimFor200.i3d"`), only needed if the server's `vehicle.modelIndex` is empty too. The server syncs it to clients as the `v.policelight.model` entity data, since the Mafia 1 client gets an empty model name
* `isEnabled(vehicle)` = whether the vehicle's light is on

Example: `findResourceByName("v-policelight").exports.setEnabled(vehicle, true);`

### Notes
* The server only keeps track of which vehicles have the light on. Each client builds and spins the lights itself.
* Players who join later get the current list when the resource loads for them
* The light turns off automatically when the vehicle is destroyed
* Lights aren't saved, so they're all off after a resource or server restart

### Config
*Configuration is in globals at the top of `client.js`.*
* `client.js`: roof height and offset, spin speed, beam count/tilt, and beam colour, power, range and cone angles
* `client.js`: optional glow light around the vehicle (`policeLightGlowEnabled`, off by default because it lights up the car's interior)
* `client.js`: bulb glow (`policeLightBulb...`): colours, size, brightness, flash and distance settings, and the bulb positions for each vehicle model
* `client.js`: flashing light (`policeLightFlash...`): models in `policeLightFlashModels` get red lights that only shine forward from the car's lamps, instead of the spinning one. Each lamp either flashes slowly on its own clock (fading on and off) or follows one of the vehicle's own beacon lamps (`beacon: "left"`/`"right"`, needs a client with `vehicle.beaconLeft`/`beaconRight`). Timing, fades, beam, bulb size and the lamps for each model

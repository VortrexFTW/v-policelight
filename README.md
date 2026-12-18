# v-policelight
## Spinning red police light on a vehicle's roof

**Note: This resource is for Mafia Connected (Mafia 1). It uses `mafia.createLight` on the client.**

### Instructions
* Put the `v-policelight` resource into your server `resources` folder
* Add the `v-policelight` resource to your server config and start the server
* Turn lights on and off from another server script with the exports below (there is no command)

### Exports (server)
* `setEnabled(vehicle, state)` = turn the light on a vehicle on or off for everybody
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

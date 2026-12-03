/*
 * Functions to connect to an external API to get the coordinates of agents
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import { randomColor } from '../libs/color.ts';
import { Object3DProgram } from './object3d_multi_shader';
import { Scene } from '../libs/scene_multi_shader.js';

// Define the agent server URI
const agent_server_uri = "http://localhost:8585/";

// Initialize arrays to store agents and obstacles
export const agents: Object3DProgram[] = [];
export const obstacles: Object3DProgram[] = [];
export const destinations: Object3DProgram[] = [];
export const roads: Object3DProgram[][] = [];
export const stats = { step: 0, onMap: 0, spawned: 0, arrived: 0 };

export interface TrafficLightObj { obj: Object3DProgram; state: 'green' | 'red'; }
export const trafficLights: TrafficLightObj[] = [];

// Define the data object to send to the server
const initData = {
    NAgents: 5,
    width: 28,
    height: 28
};


/* FUNCTIONS FOR THE INTERACTION WITH THE MESA SERVER */

/*
 * Initializes the agents model by sending a POST request to the agent server.
 */
export async function initAgentsModel() {
    try {
        // Send a POST request to the agent server to initialize the model
        let response = await fetch(agent_server_uri + "init", {
            method: 'POST',
            headers: { 'Content-Type':'application/json' },
            body: JSON.stringify(initData)
        });

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON and log the message
            let result = await response.json();
            console.log(result.message);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all agents from the agent server.
 */
export async function getAgents(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the agent positions
        let response = await fetch(agent_server_uri + "getAgents");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();
            // removal of agfetns 
            for (let i = agents.length - 1; i >= 0; i--) {

            const exists = result.positions.some(
                (agent: { id: string }) => agent.id == agents[i].id
            );

            if (!exists) {
                scene.removeObject(name + agents[i].id);
                agents.splice(i, 1);
            }
        }

            // Log the agent positions
            //console.log("getAgents positions: ", result.positions)

            // Check if the agents array is empty
            
            for (const agent of result.positions) {
                const currentAgent = agents.find(obj => obj.id == agent.id); 

                if (currentAgent) {
                    currentAgent.oldPosArray = currentAgent.posArray;
                    currentAgent.setPosition(agent.x, agent.y, agent.z);

                } else {
                    const newAgent = scene.duplicateObject(name + agent.id, name, randomColor());
                    newAgent.id = agent.id;
                    newAgent.setPosition(agent.x, agent.y, agent.z);
                    newAgent.oldPosArray = newAgent.posArray;
                    agents.push(newAgent);
                }
            }

            // if (agents.length == 0) {
            //     // Create new agents and add them to the agents array
            //     for (const agent of result.positions) {
            //         const newAgent = scene.duplicateObject(name + agent.id, name, randomColor());
            //         newAgent.id = agent.id;
            //         newAgent.setPosition(agent.x, agent.y, agent.z);
            //         // Store the initial position
            //         newAgent['oldPosArray'] = newAgent.posArray;
            //         agents.push(newAgent);
            //     }
            //     // Log the agents array
            //     //console.log("Agents:", agents);

            // } else {
            //     // Update the positions of existing agents
            //     for (const agent of result.positions) {
            //         const current_agent = agents.find((object3d) => object3d.id == agent.id);

            //         // Check if the agent exists in the agents array
            //         if(current_agent != undefined){
            //             // Update the agent's position
            //             current_agent.oldPosArray = current_agent.posArray;
            //             current_agent.setPosition(agent.x, agent.y, agent.z);
            //         }

            //         //console.log("OLD: ", current_agent.oldPosArray,
            //         //            " NEW: ", current_agent.posArray);
            //     }
            // }
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

export async function getDestinations(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the agent positions
        let response = await fetch(agent_server_uri + "getDestinations");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();
            // Log the agent positions
            //console.log("getAgents positions: ", result.positions)

            // Check if the agents array is empty
            if (destinations.length == 0) {
                // Create new agents and add them to the agents array
                for (const destination of result.positions) {
                    const newDestination = scene.duplicateObject(name + destination.id, name, randomColor());
                    newDestination.id = destination.id;
                    newDestination.setPosition(destination.x, destination.y, destination.z);
                    // Store the initial position
                    // newDestination['oldPosArray'] = newDestination.posArray;
                    destinations.push(newDestination);
                }
           
            } 
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}


/*
 * Retrieves the current positions of all obstacles from the agent server.
 */
export async function getObstacles(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the obstacle positions
        let response = await fetch(agent_server_uri + "getObstacles");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Create new obstacles and add them to the obstacles array
            for (const obstacle of result.positions) {
                const newObstacle = scene.duplicateObject(name + obstacle.id, name, randomColor());
                newObstacle.id = obstacle.id;
                newObstacle.setPosition(obstacle.x, obstacle.y, obstacle.z);
                obstacles.push(newObstacle);
            }
            // Log the obstacles array
            //console.log("Obstacles:", obstacles);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

export async function getRoads(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the road positions
        let response = await fetch(agent_server_uri + "getRoads");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Create new roads and add them to the roads array
            for (const road of result.positions) {
                const newRoad = scene.duplicateObject(name + road.id, name, randomColor());
                newRoad.id = road.id;
                newRoad.setPosition(road.x, road.y, road.z);
                roads.push([newRoad, road.direction]); // Store the road and its direction as a pair
            }
            // Log the roads array
            //console.log("Roads:", roads);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}


const TL_POSE: Record<string, { dx: number; dz: number; rot: number }> = {
    Up:    { dx: -0.6, dz:  0,   rot:  Math.PI },
    Down:  { dx:  0.6, dz:  0,   rot:  0 },
    Right: { dx:  0,   dz:  0.6, rot: -Math.PI / 2 },
    Left:  { dx:  0,   dz: -0.6, rot:  Math.PI / 2 },
};



export async function getTrafficLights(
    scene: Scene,
    name: string,
) {
    try {
        // Read-only request: the server decides red/green, we only draw it
        let response = await fetch(agent_server_uri + "getTrafficLights");

        // If the endpoint is missing there are simply no lights; nothing else breaks
        if (response.ok) {
            let result = await response.json();

            for (const tl of result.positions) {
                const state: 'green' | 'red' = tl.state === 'green' ? 'green' : 'red';
                const existing = trafficLights.find(e => e.obj.id == tl.id);

                if (existing) {
                    // Only the color changes
                    existing.state = state;
                } else {
                    const pose = TL_POSE[tl.direction] ?? TL_POSE.Up;
                    const newLight = scene.duplicateObject(name + tl.id, name, randomColor());
                    newLight.id = tl.id;
                    newLight.setPosition(tl.x + pose.dx, tl.y, tl.z + pose.dz);
                    newLight.transforms.rr.y = pose.rot;
                    trafficLights.push({ obj: newLight, state: state });
                }
            }
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Updates the agent positions by sending a request to the agent server.
 */
export async function update(
    scene: Scene,
    name: string,
) {
    try {
        // Send a request to the agent server to update the agent positions
        let response = await fetch(agent_server_uri + "update");

        // Check if the response was successful
        if (response.ok) {
            // Retrieve the updated agent positions
            const data = await response.json();
            stats.step = data.currentStep;
            stats.onMap = data.carsOnMap;
            stats.arrived = data.carsArrived;
            stats.spawned = data.carsSpawned;
            await getAgents(scene, name);
            await getTrafficLights(scene, 'tl_green');
            // Log a message indicating that the agents have been updated
            //console.log("Updated agents");
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

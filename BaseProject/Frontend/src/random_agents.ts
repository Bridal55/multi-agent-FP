/*
 * Drawing multiple objects to represent the agents from the Python server
 * Using the custom Object3D class.
 *
 * The scene shows colored cubes.
 *
 * Requires running the server from the TC2008B repo:
 * TC2008B/BaseProject/Backend/agents_server.py
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4, V3, type Mat4, type Vec3 } from '../libs/3d-lib';
import { Scene } from '../libs/scene_multi_shader.js';
import { randomColor } from '../libs/color.ts';
import { Object3DProgram } from '../libs/object3d_multi_shader.ts';
import { Camera3D } from '../libs/camera3d.ts';
import { ObjLoader, type ObjArrays } from './../libs/obj_loader.ts';
import { Light3D } from '../libs/light3d.ts';
import { cubeFaceColors } from '../libs/shapes.ts';

// Functions and arrays for the communication with the API
import { agents, obstacles, destinations, initAgentsModel,
         update, getAgents, getObstacles,
         getDestinations,
         roads, getRoads,
         trafficLights, getTrafficLights, stats } from '../libs/api_connection.js';  // getRoad getTrafficlights 

import vsColorGLSL from '../assets/shaders/vs_phong_texture.glsl?raw'; 
import fsColorGLSL from '../assets/shaders/fs_phong_texture.glsl?raw';

// Skybox shaders
import vsSkyGLSL from '../assets/shaders/vs_sky.glsl?raw';
import fsSkyGLSL from '../assets/shaders/fs_sky.glsl?raw';


//obj's

//destination house 
import destinationString from './../assets/obj/house.obj?raw';
import destinationMTL from './../assets/obj/house.mtl?raw';

//building 1
import buildingString from './../assets/obj/b1.obj?raw';
import buildingMTL from './../assets/obj/b1.mtl?raw';

//b2 
import building2String from './../assets/obj/b2.obj?raw';
import building2MTL from './../assets/obj/b2.mtl?raw';

//b3 
import building3String from './../assets/obj/b3.obj?raw';
import building3MTL from './../assets/obj/b3.mtl?raw';

//b4
import building4String from './../assets/obj/b4.obj?raw';
import building4MTL from './../assets/obj/b4.mtl?raw';


//car 
import carString from './../assets/obj/car.obj?raw';
import carMTL from './../assets/obj/car.mtl?raw';

//road 
import roadString from './../assets/obj/road.obj?raw';
import roadMTL from './../assets/obj/road.mtl?raw';

//traffic light 
import trafficLightStringGreen from './../assets/obj/tl_green.obj?raw';
import trafficLightStringRed from './../assets/obj/tl_red.obj?raw';
import trafficLightMTL from './../assets/obj/tl.mtl?raw';
import trafficLightTexUrl from './../assets/obj/citybits_texture.png';

//skybox (assets del repo TC2008B)
import skyboxString from './../assets/obj/skybox.obj?raw';
import skyboxTexUrl from './../assets/obj/Cubemap_Sky_08-512x512.png';



function fitToCell(arrays: ObjArrays, size = 1.0, margin = 0.9): number {
    const p = arrays.a_position.data;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) {
        for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k], p[i + k]);
            max[k] = Math.max(max[k], p[i + k]);
        }
    }
    const width = max[0] - min[0];
    const depth = max[2] - min[2];
    const s = (size * margin) / Math.max(width, depth);
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;

    for (let i = 0; i < p.length; i += 3) {
        p[i]     = (p[i]     - cx)     * s;
        p[i + 1] = (p[i + 1] - min[1]) * s;
        p[i + 2] = (p[i + 2] - cz)     * s;
    }
    console.log('fitted size:', width * s, (max[1] - min[1]) * s, depth * s);
    return (max[1] - min[1]) * s;
}

function scaleMesh(arrays: ObjArrays, s: number): void { // light traffic position 
    const p = arrays.a_position.data;
    for (let i = 0; i < p.length; i++) {
        p[i] *= s;
    }
}



// Define the shader code, using GLSL 3.00



class APIConnectionScene extends Scene {

    // Variable for the scene settings
    settings = {
        // Speed in degrees
        rotationSpeed: {
            x: 10,
            y: 10,
            z: 10,
        },
        updateDelay: 1000,
    };

    private readonly buildingModels = [
        { name: 'building', obj: buildingString, mtl: buildingMTL },
        { name: 'building2', obj: building2String, mtl: building2MTL },
        { name: 'building3', obj: building3String, mtl: building3MTL },
        { name: 'building4', obj: building4String, mtl: building4MTL },
    ];
    private readonly buildingByCell = new Map<string, string>();
    objStrings = {
         'car': carString,
         'road': roadString,
        'destination': destinationString,
        'tl_green': trafficLightStringGreen,
        'tl_red': trafficLightStringRed,
    };

    // Duration of the animation in milliseconds
    camera: Camera3D;
    sun: Light3D[] = [];
    object: Object3DProgram;
    elapsed: number = 0;
    private updating = false;
    private travel = 0;
    private readonly carYawOffset = 0;

    private readonly carMotion = new Map<Object3DProgram, {
        from: [number, number];
        to: [number, number];
        last: [number, number];
    }>();


    textures : Record<string , WebGLTexture> = {}
    constructor(gl: WebGL2RenderingContext) {
        super(gl, {
            color: {vs: vsColorGLSL, fs: fsColorGLSL},
            sky:   {vs: vsSkyGLSL,   fs: fsSkyGLSL},
        });
   

        // Configure the camera for this scene
        this.camera = new Camera3D(
            0,              // ID
            10,             // Distance to target
            4,              // Azimut
            0.8,              // Elevation
            [0, 0, 10],
            [0, 0, 0]);
        // Place the camera in a different position, where it can view the scene
        this.camera.panOffset = [0, 8, 0];
        // Make the camera respond to keyboard events
        this.camera.setupControls();
        
        this.addLight('sun', new Light3D(
            0,
            [18, 40, 18],
            [0.35, 0.35, 0.35, 1.0],
            [0.9, 0.9, 0.85, 1.0],
            [1.0, 1.0, 1.0, 1.0],
        ));
        // let buildingLoader = new ObjLoader();
        let carLoader = new ObjLoader();
        let roadLoader = new ObjLoader();
        let destinationLoader = new ObjLoader();
        let trafficLightLoaderGreen = new ObjLoader();
        let trafficLightLoaderRed = new ObjLoader();
        let skyBoxLoader = new ObjLoader();

        // buildingLoader.loadMtl(buildingMTL);
        carLoader.loadMtl(carMTL);
        roadLoader.loadMtl(roadMTL);
        destinationLoader.loadMtl(destinationMTL);
        trafficLightLoaderGreen.loadMtl(trafficLightMTL);
        trafficLightLoaderRed.loadMtl(trafficLightMTL);

        for (const model of this.buildingModels) { // buidlings random choice loader 
            const loader = new ObjLoader();
            loader.loadMtl(model.mtl);
            const arrays = loader.loadObj(model.obj);
            fitToCell(arrays, 1.3, 0.8);
            this.addObject(model.name, 'color', arrays, randomColor());
        }

        
        // let buildingArrays = buildingLoader.loadObj(this.objStrings['building']);
        // fitToCell(buildingArrays, 1.3, 0.8);
        // this.addObject('building','color',buildingArrays,randomColor())

        let carArrays = carLoader.loadObj(this.objStrings['car']);
        fitToCell(carArrays, 1, 0.9);
        this.addObject('car','color',carArrays,randomColor())

        let roadArrays = roadLoader.loadObj(this.objStrings['road']);
        fitToCell(roadArrays, 1.2, 0.9);
        this.addObject('road','color',roadArrays,randomColor())

        let destinationArrays = destinationLoader.loadObj(this.objStrings['destination']);
        fitToCell(destinationArrays, 0.5, 0.9);
        this.addObject('destination','color',destinationArrays,randomColor())

        // One mesh per light state; they share the same geometry and texture
        let trafficLightArraysGreen = trafficLightLoaderGreen.loadObj(this.objStrings['tl_green']);
        scaleMesh(trafficLightArraysGreen, 1.0);
        this.addObject('tl_green','color',trafficLightArraysGreen,randomColor())

        let trafficLightArraysRed = trafficLightLoaderRed.loadObj(this.objStrings['tl_red']);
        scaleMesh(trafficLightArraysRed, 1.0);
        this.addObject('tl_red','color',trafficLightArraysRed,randomColor())

        let skyboxArray = skyBoxLoader.loadObj(skyboxString);
        scaleMesh(skyboxArray, 10);
        this.addObject('skybox', 'sky', skyboxArray, randomColor());

        const white = twgl.createTexture(gl, { src: [255, 255, 255, 255], min: gl.NEAREST, mag: gl.NEAREST });
        // this.textures['building'] = white;
        this.textures['car'] = white;
        this.textures['road'] = white;
        this.textures['destination'] = white;

        // Palette texture of the traffic light (flipY because OBJ UVs start at the bottom)
        const trafficLightTexture = twgl.createTexture(gl, {
            src: trafficLightTexUrl,
            flipY: 1,
            min: gl.LINEAR,
            mag: gl.LINEAR,
            wrap: gl.CLAMP_TO_EDGE,
        });
        this.textures['tl_green'] = trafficLightTexture;
        this.textures['tl_red'] = trafficLightTexture;

        const skyboxTexture = twgl.createTexture(gl, {
            src: skyboxTexUrl,
            flipY: 1,
            min: gl.LINEAR,
            mag: gl.LINEAR,
            wrap: gl.CLAMP_TO_EDGE,
        });
        this.textures['skybox'] = skyboxTexture;

        this.object = this.addObject('cube', 'color', cubeFaceColors(0.5), randomColor());
    }

    prepareObject(object: Object3DProgram, viewProjectionMatrix: Mat4, name: string, direction?: string): void {
        // Get the WebGL context and program info
        
        // Prepare the vector for translation and scale
        const v3_tra: Vec3 = object.posArray;
        const v3_sca: Vec3 = object.scaArray;

        // Create the individual transform matrices
        const scaMat: Mat4 = M4.scale(v3_sca);
        const rotXMat: Mat4 = M4.rotationX(object.transforms.rr.x);
        let rotYMat: Mat4 = M4.rotationY(object.transforms.rr.y);
        if (direction && direction == 'Up' || direction == 'Down') {
            let angleDegrees: number = 90;
            let angleRad: number = angleDegrees * Math.PI / 180;
            rotYMat = M4.rotationY(object.transforms.rr.y + angleRad);
        }
        
        
        const rotZMat: Mat4 = M4.rotationZ(object.transforms.rr.z);
        const traMat: Mat4 = M4.translation(v3_tra);

        // Create the composite matrix with all transformations
        let transforms: Mat4 = M4.identity();
        transforms = M4.multiply(scaMat, transforms);
        transforms = M4.multiply(rotXMat, transforms);
        transforms = M4.multiply(rotYMat, transforms);
        transforms = M4.multiply(rotZMat, transforms);
        transforms = M4.multiply(traMat, transforms);

        // Apply the projection to the final matrix for the
        // World-View-Projection
        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        // The matrix to be used for normal transformations
        const normalMat = M4.transpose(M4.inverse(transforms));

        const textured = name.startsWith('tl_');
        let uniforms = {
            u_world: transforms,
            u_worldViewProjection: wvpMat,
            u_worldInverseTransform: normalMat,
            u_texture: this.textures[name],
            u_useTexture: textured ? 1 : 0,
            u_tint: object.color,
            u_tintAmount: 0.0,
            u_specularColor: [0.3,0.3,0.3,1.0],
            u_shininess: 10,
        }

        this.drawObject(name, uniforms);
    }

    // Function to do the actual display of the scene
    async render(deltaTime: number): Promise<number> {
        const { gl } = this;

        // Clear the canvas
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // Tell webgl to cull faces
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);

        let sun = this.getLight('sun');

        // Scene uniforms
        const globalUniforms = {
            u_viewWorldPosition: this.camera.posArray,
            u_lightWorldPosition: sun.posArray,
            u_ambientLight: sun.ambient,
            u_diffuseLight: sun.diffuse,
            u_specularLight: sun.specular,
        }
        // Set the global uniforms for all the programs used
        for (const [_name, program] of this.programs) {
            gl.useProgram(program.program);
            twgl.setUniforms(program, globalUniforms);
        }

        // Check for camera keys and update the camera position
        this.camera.checkKeys();
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        this.renderSkybox(viewProjectionMatrix);
        this.renderObstacles(viewProjectionMatrix, deltaTime);
        this.renderAgents(viewProjectionMatrix, deltaTime);
        this.renderDestinations(viewProjectionMatrix, deltaTime);
        this.renderRoads(viewProjectionMatrix, deltaTime);
        this.renderTrafficLights(viewProjectionMatrix, deltaTime);
        // Update the scene after the elapsed duration
        this.elapsed += deltaTime;
        this.travel += deltaTime;

        if (this.elapsed >= this.settings.updateDelay && !this.updating) {
            this.updating = true;
            void this.updateCarPositions();
        }

        return 0;
    }

    // renderObstacles(
    //     viewProjectionMatrix: Mat4,
    //     deltaTime: number
    // ): void {
    //     for (const object of obstacles) {
    //             this.prepareObject(object, viewProjectionMatrix, 'building');
    //     }

    // }

    renderObstacles(
        viewProjectionMatrix: Mat4,
        deltaTime: number
    ): void {
        for (const object of obstacles) {
            const [x, , z] = object.posArray;
            const cell = x + ',' + z;
            let modelName = this.buildingByCell.get(cell);
            if (modelName === undefined) {
                const index = Math.floor(Math.random() * this.buildingModels.length);
                modelName = this.buildingModels[index]!.name;
                this.buildingByCell.set(cell, modelName);
            }
            this.prepareObject(object, viewProjectionMatrix, modelName);
        }

    }


    private async updateCarPositions(): Promise<void> {
    try {
        await update(this, 'car');

        // Remove animation data for deleted cars.
        const activeCars = new Set(agents);

        for (const car of this.carMotion.keys()) {
            if (!activeCars.has(car)) {
                this.carMotion.delete(car);
            }
        }

        // Update the movement of each car.
        for (const car of agents) {
            const [x, , z] = car.posArray;

            const target: [number, number] = [x, z];
            const start = this.carMotion.get(car)?.last ?? target;

            this.carMotion.set(car, {
                from: start,
                to: target,
                last: start,
            });
        }

        this.travel = 0;

    } catch (error) {
        console.error('Error updating cars:', error);
    } finally {
        this.elapsed = 0;
        this.updating = false;
    }
    }

    renderAgents(
    viewProjectionMatrix: Mat4,
    deltaTime: number
    ): void {
    const duration = Math.max(this.settings.updateDelay , 1);
    const t = Math.min(this.travel / duration, 1);

    for (const car of agents) {

        const [realX, realY, realZ] = car.posArray;

        let motion = this.carMotion.get(car);

        if (motion === undefined) {
            const position: [number, number] = [realX, realZ];

            motion = {
                from: position,
                to: position,
                last: position
            };

            this.carMotion.set(car, motion);
        }

        const dx = motion.to[0] - motion.from[0];
        const dz = motion.to[1] - motion.from[1];

        // Smooth rotation
        if (dx !== 0 || dz !== 0) {
            const targetYaw = Math.atan2(dx, dz) + this.carYawOffset;

            let difference = targetYaw - car.transforms.rr.y;

            difference = Math.atan2(
                Math.sin(difference),
                Math.cos(difference)
            );

            car.transforms.rr.y += difference * Math.min(1, deltaTime / 150);
        }

        // Smooth movement
        const x = motion.from[0] + dx * t;
        const z = motion.from[1] + dz * t;

        motion.last = [x, z];

        car.setPosition(x, realY, z);

        try {
            this.prepareObject(car, viewProjectionMatrix, 'car');
        } finally {
            car.setPosition(realX, realY, realZ);
        }
    }
    }

    renderDestinations(
        viewProjectionMatrix: Mat4,
        deltaTime: number
    ): void {
        for (const object of destinations) {
                this.prepareObject(object, viewProjectionMatrix, 'destination');
        }
    }

    renderRoads(
        viewProjectionMatrix: Mat4,
        deltaTime: number
    ): void {
        for (const object of roads) {
                this.prepareObject(object[0], viewProjectionMatrix, 'road', object[1]);
        }
    }

    renderTrafficLights(
        viewProjectionMatrix: Mat4,
        deltaTime: number
    ): void {
        for (const object of trafficLights) {
                this.prepareObject(object.obj, viewProjectionMatrix, 'tl_' + object.state);
        }
    }

    renderSkybox(
        viewProjectionMatrix: Mat4
    ): void {
        const { gl } = this;
        const sky = this.getObject('skybox');
        const [cx, cy, cz] = this.camera.posArray;
        sky.setPosition(cx, cy, cz);
        gl.depthMask(false);
        this.prepareObject(sky, viewProjectionMatrix, 'skybox');
        gl.depthMask(true);
    }

    // Setup UI controls to transform the object
    setupUI() {
        const gui = new GUI();

        const animFolder = gui.addFolder('Animation:')

        animFolder.add( this.settings, 'updateDelay', 0, 2000)

        const statsFolder = gui.addFolder('Estadísticas');
        statsFolder.add(stats, 'onMap').name('Autos en el mapa').disable().listen();
        statsFolder.add(stats, 'step').name('Step actual').disable().listen();
        statsFolder.add(stats, 'spawned').name('Autos spawneados ').disable().listen();
        statsFolder.add(stats, 'arrived').name('Autos que llegaron a su destino ').disable().listen();
    }
}

/*
 * Main function to initialize the WebGL context, create the scene, and set up the UI.
 */
async function main(): Promise<number> {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
        throw new Error('No canvas element found in the document');
    }

    const gl = canvas.getContext('webgl2');
    if (!gl) {
        throw new Error('WebGL2 is not supported by this browser');
    }

    const scene = new APIConnectionScene(gl);

    // Initialize the agents model
    await initAgentsModel();

    // Get the agents and obstacles
    await getAgents(scene, 'car');
    await getObstacles(scene, 'building');
    await getDestinations(scene, 'destination');
    await getRoads(scene, 'road');
    await getTrafficLights(scene, 'tl_green');

    scene.setupUI();
    scene.draw(0);

    return 0;
}

main()
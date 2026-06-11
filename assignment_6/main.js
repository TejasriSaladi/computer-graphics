let isPaused = false;

const VS_SOURCE = `
    attribute vec4 aVertexPosition;
    attribute vec3 aVertexNormal;

    uniform mat4 uNormalMatrix;
    uniform mat4 uModelViewMatrix;
    uniform mat4 uProjectionMatrix;

    varying highp vec3 vLighting;
    varying highp vec3 vNormal;
    varying highp vec4 vPos;

    void main(void) {
        gl_Position = uProjectionMatrix * uModelViewMatrix * aVertexPosition;
        vPos = aVertexPosition;
        
        highp vec3 ambientLight = vec3(0.1, 0.1, 0.2);
        highp vec3 directionalLightColor = vec3(1.0, 0.9, 0.8);
        highp vec3 directionalVector = normalize(vec3(0.85, 0.8, 0.75));

        highp vec4 transformedNormal = uNormalMatrix * vec4(aVertexNormal, 1.0);
        vNormal = transformedNormal.xyz;

        highp float directional = max(dot(transformedNormal.xyz, directionalVector), 0.0);
        vLighting = ambientLight + (directionalLightColor * directional);
    }
`;

const FS_SOURCE = `
    precision highp float;

    varying highp vec3 vLighting;
    varying highp vec3 vNormal;
    varying highp vec4 vPos;

    uniform vec4 uBaseColor;
    uniform float uIsFloor;
    uniform float uTime;

    float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);

        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));

        vec2 u = f * f * (3.0 - 2.0 * f);

        float res = mix(a, b, u.x) +
                    (c - a) * u.y * (1.0 - u.x) +
                    (d - b) * u.x * u.y;
        return res;
    }

    float fbm(vec2 p) {
        float value = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
            value += amp * noise(p);
            p *= 2.0;
            amp *= 0.5;
        }
        return value;
    }

    void main(void) {
        vec4 materialColor = uBaseColor;

        if (uIsFloor > 0.5) {
            vec3 baseCol = vec3(0.05, 0.05, 0.08);

            float gridSize = 2.0;
            float lineWidth = 0.04;
            float gx = abs(mod(vPos.x, gridSize) - gridSize * 0.5);
            float gz = abs(mod(vPos.z, gridSize) - gridSize * 0.5);
            float lineX = step(gridSize * 0.5 - lineWidth, gx);
            float lineZ = step(gridSize * 0.5 - lineWidth, gz);
            float gridLine = clamp(lineX + lineZ, 0.0, 1.0);
            vec3 gridColor = vec3(0.15, 0.6, 1.0);

            vec2 uv = vPos.xz * 0.25 + vec2(uTime * 0.5, uTime * 0.25);
            float n = fbm(uv);
            float cracks = smoothstep(0.6, 0.95, n);
            vec3 crackColor = vec3(0.2, 0.9, 1.0);

            vec3 col = baseCol;
            col = mix(col, gridColor, gridLine);
            col = mix(col, crackColor, cracks);

            materialColor = vec4(col, 1.0);

            float dist = length(vPos.xyz);
            float alphaFade = 1.0 - smoothstep(20.0, 60.0, dist);
            materialColor.a *= alphaFade;
        }

        if (uIsFloor < 0.5) {
            float r = length(vPos.xyz);
            float innerGlow = smoothstep(0.8, 0.0, r);
            float outerGlow = smoothstep(1.8, 0.4, r);
            vec3 base = uBaseColor.rgb;
            vec3 emissiveCore = vec3(0.7, 0.9, 1.0) * innerGlow;
            vec3 halo = vec3(0.25, 0.45, 0.9) * outerGlow;

            materialColor.rgb = base + emissiveCore + halo;
            materialColor.a = mix(0.15, 1.0, innerGlow);
        }

        float brightness = max(max(materialColor.r, materialColor.g), materialColor.b);
        vec3 bloom = vec3(brightness * 0.4);

        vec3 litColor = materialColor.rgb * vLighting + bloom;

        vec3 lightDir = normalize(vec3(0.85, 0.8, 0.75));
        vec3 viewDir = vec3(0.0, 0.0, 1.0);
        vec3 normal = normalize(vNormal);
        vec3 reflectDir = reflect(-lightDir, normal);
        float spec = pow(max(dot(viewDir, reflectDir), 0.0), 32.0);
        vec3 specular = vec3(1.0) * spec * 0.5;

        gl_FragColor = vec4(litColor + specular, materialColor.a);
    }
`;

class InputHandler {
    constructor(canvas) {
        this.canvas = canvas;
        this.yaw = 0;
        this.pitch = 0;
        this.zoom = -15;
        this.isDragging = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.initEvents();
    }

    initEvents() {
        this.canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        });

        document.addEventListener('mouseup', () => this.isDragging = false);

        document.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            const dx = e.clientX - this.lastMouseX;
            const dy = e.clientY - this.lastMouseY;

            this.yaw += dx * 0.01;
            this.pitch += dy * 0.01;
            this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));

            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        });

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.zoom += e.deltaY * 0.01;
            this.zoom = Math.min(-2, Math.max(-50, this.zoom));
        });
    }
}

class Mesh {
    constructor(gl, vertices, normals, indices, color, isFloor = false) {
        this.gl = gl;
        this.color = color;
        this.isFloor = isFloor;
        this.count = indices.length;

        this.positionBuffer = this.create(gl.ARRAY_BUFFER, new Float32Array(vertices));
        this.normalBuffer = this.create(gl.ARRAY_BUFFER, new Float32Array(normals));
        this.indexBuffer = this.create(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices));
    }

    create(type, data) {
        const b = this.gl.createBuffer();
        this.gl.bindBuffer(type, b);
        this.gl.bufferData(type, data, this.gl.STATIC_DRAW);
        return b;
    }

    draw(gl, programInfo, modelMatrix) {
        gl.uniformMatrix4fv(programInfo.uniformLocations.modelViewMatrix, false, modelMatrix);

        const normalMatrix = mat4.create();
        mat4.invert(normalMatrix, modelMatrix);
        mat4.transpose(normalMatrix, normalMatrix);
        gl.uniformMatrix4fv(programInfo.uniformLocations.normalMatrix, false, normalMatrix);

        gl.uniform4fv(programInfo.uniformLocations.baseColor, this.color);
        gl.uniform1f(programInfo.uniformLocations.isFloor, this.isFloor ? 1.0 : 0.0);

        this.bind(programInfo.attribLocations.vertexPosition, this.positionBuffer, 3);
        this.bind(programInfo.attribLocations.vertexNormal, this.normalBuffer, 3);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    }

    bind(location, buffer, size) {
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buffer);
        this.gl.vertexAttribPointer(location, size, this.gl.FLOAT, false, 0, 0);
        this.gl.enableVertexAttribArray(location);
    }
}

function createCubeData() {
    return {
        positions: [
            -1,-1,1, 1,-1,1, 1,1,1, -1,1,1,
            -1,-1,-1,-1,1,-1,1,1,-1,1,-1,-1,
            -1,1,-1,-1,1,1,1,1,1,1,1,-1,
            -1,-1,-1,1,-1,-1,1,-1,1,-1,-1,1,
            1,-1,-1,1,1,-1,1,1,1,1,-1,1,
            -1,-1,-1,-1,-1,1,-1,1,1,-1,1,-1
        ],
        normals: [
            0,0,1,0,0,1,0,0,1,0,0,1,
            0,0,-1,0,0,-1,0,0,-1,0,0,-1,
            0,1,0,0,1,0,0,1,0,0,1,0,
            0,-1,0,0,-1,0,0,-1,0,0,-1,0,
            1,0,0,1,0,0,1,0,0,1,0,0,
            -1,0,0,-1,0,0,-1,0,0,-1,0,0
        ],
        indices: [
            0,1,2,0,2,3,
            4,5,6,4,6,7,
            8,9,10,8,10,11,
            12,13,14,12,14,15,
            16,17,18,16,18,19,
            20,21,22,20,22,23
        ]
    };
}

function createPlaneData() {
    const s = 50;
    return {
        positions: [-s,0,-s, s,0,-s, s,0,s, -s,0,s],
        normals: [0,1,0,0,1,0,0,1,0,0,1,0],
        indices: [0,1,2,0,2,3]
    };
}

// =================== SHADER INIT ======================
function initShaderProgram(gl, vs, fs) {
    const load = (t, src) => {
        const sh = gl.createShader(t);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(sh));
            return null;
        }
        return sh;
    };

    const v = load(gl.VERTEX_SHADER, vs);
    const f = load(gl.FRAGMENT_SHADER, fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(prog));
    }
    return prog;
}

// =================== MAIN ======================
async function main() {
    const canvas = document.querySelector("#glcanvas");
    const gl = canvas.getContext("webgl");
    if (!gl) return alert("WebGL not supported");

    document.getElementById("pauseBtn").onclick = () => {
        isPaused = !isPaused;
        document.getElementById("pauseBtn").innerText = isPaused ? "Resume" : "Pause";
    };

    const resize = () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        gl.viewport(0, 0, canvas.width, canvas.height);
    };
    window.addEventListener("resize", resize);
    resize();

    const input = new InputHandler(canvas);

    let porscheModel = null;
    const porscheJSON = await fetch("porsche.json").then(r => r.json());

    porscheModel = new Mesh(
        gl,
        porscheJSON.vertexPositions,
        porscheJSON.vertexNormals,
        porscheJSON.indices,
        [1.0, 0.5, 0.0, 1.0]
    );

    const cubeData = createCubeData();
    const planeData = createPlaneData();

    const cubeMesh = new Mesh(gl, cubeData.positions, cubeData.normals, cubeData.indices, [1,0.2,0.3,1]);
    const cubeMesh2 = new Mesh(gl, cubeData.positions, cubeData.normals, cubeData.indices, [0.2,0.5,1,1]);
    const floorMesh = new Mesh(gl, planeData.positions, planeData.normals, planeData.indices, [0.1,0.1,0.1,1], true);

    const shaderProgram = initShaderProgram(gl, VS_SOURCE, FS_SOURCE);

    const programInfo = {
        program: shaderProgram,
        attribLocations: {
            vertexPosition: gl.getAttribLocation(shaderProgram, "aVertexPosition"),
            vertexNormal: gl.getAttribLocation(shaderProgram, "aVertexNormal")
        },
        uniformLocations: {
            projectionMatrix: gl.getUniformLocation(shaderProgram, "uProjectionMatrix"),
            modelViewMatrix: gl.getUniformLocation(shaderProgram, "uModelViewMatrix"),
            normalMatrix: gl.getUniformLocation(shaderProgram, "uNormalMatrix"),
            baseColor: gl.getUniformLocation(shaderProgram, "uBaseColor"),
            isFloor: gl.getUniformLocation(shaderProgram, "uIsFloor"),
            time: gl.getUniformLocation(shaderProgram, "uTime")
        }
    };

    let then = 0;

    function render(now) {
        if (!isPaused) {
        now *= 0.001;
        const delta = now - then;
        then = now;

        gl.clearColor(0.05,0.05,0.05,1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        const proj = mat4.create();
        mat4.perspective(proj, 45*Math.PI/180, canvas.width/canvas.height, 0.1, 100);

        const view = mat4.create();
        const camX = Math.sin(input.yaw) * Math.cos(input.pitch) * -input.zoom;
        const camY = Math.sin(input.pitch) * -input.zoom;
        const camZ = Math.cos(input.yaw) * Math.cos(input.pitch) * -input.zoom;
        mat4.lookAt(view, [camX,camY,camZ], [0,0,0], [0,1,0]);

        gl.useProgram(shaderProgram);
        gl.uniformMatrix4fv(programInfo.uniformLocations.projectionMatrix, false, proj);
        gl.uniform1f(programInfo.uniformLocations.time, now);

        const mvFloor = mat4.create();
        mat4.multiply(mvFloor, view, mvFloor);
        mat4.translate(mvFloor, mvFloor, [0,-2,0]);
        floorMesh.draw(gl, programInfo, mvFloor);

        if (porscheModel) {
            const mvP = mat4.create();
            mat4.copy(mvP, view);
            mat4.translate(mvP, mvP, [0,2,0]);
            mat4.rotate(mvP, mvP, now, [0,1,0]);

            const PORSCHE_SCALE = 1.5;
            mat4.scale(mvP, mvP, [PORSCHE_SCALE, PORSCHE_SCALE, PORSCHE_SCALE]);

            porscheModel.draw(gl, programInfo, mvP);
        }

        for (let i = 0; i < 10000; i++) {
            const mv = mat4.create();
            mat4.copy(mv, view);

            const radius = 3.8;
            const angle = now * 2;
            const tiltX = i*0.6;
            const tiltZ = i*0.4;

            mat4.translate(mv, mv, [0,2,0]);
            mat4.rotate(mv, mv, tiltX, [1,0,0]);
            mat4.rotate(mv, mv, tiltZ, [0,0,1]);
            mat4.rotate(mv, mv, angle, [0,1,0]);
            mat4.translate(mv, mv, [radius,0,0]);
            mat4.scale(mv, mv, [0.3,0.3,0.3]);
            mat4.rotate(mv, mv, now*2, [1,1,0]);

            cubeMesh2.draw(gl, programInfo, mv);
        }
        }
        requestAnimationFrame(render);
    }
    requestAnimationFrame(render);
}

main();

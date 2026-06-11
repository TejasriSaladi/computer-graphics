let webGLContext;
let sceneCanvas;
let transformStack = [];
let rotationZ = 0.0;
let rotationY = 0.0;
let prevMouseX = 0.0;
let prevMouseY = 0.0;

let attribPosition;
let attribNormal;
let attribTexCoord;
let uniformModelMatrix;
let uniformViewMatrix;
let uniformProjMatrix;
let uniformWorldNormalMatrix;
let uniformDiffuseColor;
let uniformLightPosition;
let uniformSpecularAlpha;
let uniformAmbientFactor;
let uniformLightIntensity;
let uniformBlendFraction;
let uniformTextureFlag;
let uniformAlphaFlag;
let uniformRefractFlag;
let uniformCameraPos;
let uniformBaseTexture;
let uniformEnvCubeMap;

let viewMatrix = mat4.create();
let modelMatrix = mat4.create();
let projMatrix = mat4.create();
let worldNormalMatrix = mat4.create();

let textureFlag = 0;
let alphaFlag = 0;
let refractFlag = 0;
let blendFraction = 0.0;

let cubeVertexBuffer;
let cubeIndexBuffer;
let cubeNormalBuffer;
let cubeTexBuffer;
let sphereVertexBuffer;
let sphereIndexBuffer;
let sphereNormalBuffer;
let sphereTexBuffer;
let quadVertexBuffer;
let quadIndexBuffer;
let quadTexBuffer;
let meshVertexBuffer;
let meshNormalBuffer;
let meshIndexBuffer;
let meshTexBuffer;

let sphereVertices = [];
let sphereIndices = [];
let sphereNormals = [];
let sphereTexCoords = [];

const camera = {
  position: [0.0, 1.0, 4.0],
  coi: [0.0, 0.0, 0.0],
  up: [0.0, 1.0, 0.0],
};
const light = {
  position: [-2.0, 5.0, 6.0],
  intensity: 1.0,
  ambient: 0.2,
  specularAlpha: 35.0,
};

let cubeMapTexture;
let sampleTexture;
let earthTexture;
let fenceTexture;
let woodTexture;
let posXTexture;
let negXTexture;
let posYTexture;
let negYTexture;
let posZTexture;
let negZTexture;

const meshFile = "teapot.json";
let animationFrame;
let rotationDegree = 0.0;

const CANVAS_SIZE = 600;
const FOV = 60;
const NEAR_PLANE = 0.01;
const FAR_PLANE = 1000;
const BACKGROUND_SCALE = 30.2;
const MESH_SCALE = 0.1;
const SPHERE_SCALE = 0.4;
const CUBE_SCALE = 0.6;

const vertexShaderSrc = `#version 300 es
in vec3 vertPosition;
in vec3 vertNormal;
in vec2 vertTexCoord;
uniform mat4 modelMat;
uniform mat4 projMat;
uniform mat4 viewMat;
uniform vec3 lightPosition;
out vec3 worldPos;
out vec3 worldNorm;
out vec3 viewPos;
out vec3 viewNorm;
out vec3 viewLight;
out vec2 texCoord;
void main() {
  mat4 projViewModel = projMat * viewMat * modelMat;
  gl_Position = projViewModel * vec4(vertPosition, 1.0);
  vec4 wPos = modelMat * vec4(vertPosition, 1.0);
  worldPos = wPos.xyz;
  mat3 normMatrix = transpose(inverse(mat3(modelMat)));
  worldNorm = normalize(normMatrix * vertNormal);
  mat4 viewModel = viewMat * modelMat;
  viewPos = (viewModel * vec4(vertPosition, 1.0)).xyz;
  mat4 normTrans = transpose(inverse(viewModel));
  viewNorm = (normTrans * vec4(vertNormal, 1.0)).xyz;
  viewLight = (viewMat * vec4(lightPosition, 1.0)).xyz;
  texCoord = vertTexCoord;
}`;

const fragmentShaderSrc = `#version 300 es
precision mediump float;
in vec3 worldPos;
in vec3 worldNorm;
in vec3 viewPos;
in vec3 viewNorm;
in vec3 viewLight;
in vec2 texCoord;
uniform vec4 diffuseColor;
uniform samplerCube envCubeMap;
uniform sampler2D baseTexture;
uniform vec3 cameraPos;
uniform float specularAlpha;
uniform float ambientFactor;
uniform float lightIntensity;
uniform int texFlag;
uniform int alphaFlag;
uniform int refractFlag;
uniform float blendFraction;
out vec4 outColor;

void main() {
  vec3 lightDir = normalize(viewLight - viewPos);
  vec3 normal = normalize(viewNorm);
  vec3 viewDir = normalize(-viewPos);
  vec3 reflectDir = normalize(reflect(-lightDir, normal));
  float diffuse = lightIntensity * max(dot(lightDir, normal), 0.0);
  float specular = lightIntensity * pow(max(dot(viewDir, reflectDir), 0.0), specularAlpha);
  float ambient = lightIntensity * ambientFactor;
  vec3 baseColor = diffuse * diffuseColor.rgb + ambient * diffuseColor.rgb;
  if (texFlag == 0) {
    vec3 eyeToSurface = normalize(worldPos - cameraPos);
    vec3 reflectionDir = refractFlag == 0 ? normalize(reflect(eyeToSurface, normalize(worldNorm))) : normalize(refract(eyeToSurface, normalize(worldNorm), 0.99));
    outColor = vec4(baseColor, 1.0) * blendFraction + texture(envCubeMap, reflectionDir) * (1.0 - blendFraction) + vec4(specular * vec3(3, 3, 3), 1.0);
  } else {
    if (alphaFlag == -1) {
      outColor = texture(baseTexture, texCoord) + specular * vec4(1, 1, 1, 1);
    } else if (alphaFlag == 0) {
      vec2 flippedTexCoord = vec2(texCoord.x, -texCoord.y);
      outColor = texture(baseTexture, flippedTexCoord);
    } else {
      vec4 texColor = texture(baseTexture, texCoord);
      if (texColor.a <= 0.1) discard;
      else outColor = vec4(0.0, 0.0, 0.0, 0.95);
    }
  }
}`;

const pushTransform = (stack, matrix) => {
  const copy = mat4.create(matrix);
  stack.push(copy);
};

const popTransform = (stack) => {
  if (stack.length > 0) return stack.pop();
  console.error("Transform stack is empty!");
};

const degToRad = (degrees) => (degrees * Math.PI) / 180;

const createVertexShader = (code) => {
  const shader = webGLContext.createShader(webGLContext.VERTEX_SHADER);
  webGLContext.shaderSource(shader, code);
  webGLContext.compileShader(shader);
  if (!webGLContext.getShaderParameter(shader, webGLContext.COMPILE_STATUS)) {
    console.error(
      "Vertex shader compilation failed:",
      webGLContext.getShaderInfoLog(shader)
    );
    return null;
  }
  return shader;
};

const createFragmentShader = (code) => {
  const shader = webGLContext.createShader(webGLContext.FRAGMENT_SHADER);
  webGLContext.shaderSource(shader, code);
  webGLContext.compileShader(shader);
  if (!webGLContext.getShaderParameter(shader, webGLContext.COMPILE_STATUS)) {
    console.error(
      "Fragment shader compilation failed:",
      webGLContext.getShaderInfoLog(shader)
    );
    return null;
  }
  return shader;
};

const initializeShaders = (vertCode, fragCode) => {
  const program = webGLContext.createProgram();
  const vertShader = createVertexShader(vertCode);
  const fragShader = createFragmentShader(fragCode);
  if (!vertShader || !fragShader) return null;
  webGLContext.attachShader(program, vertShader);
  webGLContext.attachShader(program, fragShader);
  webGLContext.linkProgram(program);
  if (!webGLContext.getProgramParameter(program, webGLContext.LINK_STATUS)) {
    console.error(
      "Shader program linking failed:",
      webGLContext.getProgramInfoLog(program)
    );
    return null;
  }
  webGLContext.useProgram(program);
  return program;
};

const initializeWebGLContext = (canvas) => {
  try {
    webGLContext = canvas.getContext("webgl2");
    if (!webGLContext) throw new Error("WebGL2 not supported");
    webGLContext.viewportWidth = canvas.width;
    webGLContext.viewportHeight = canvas.height;
  } catch (e) {
    console.error("WebGL initialization failed:", e.message);
    alert("Failed to initialize WebGL2 context");
    return false;
  }
  return true;
};

const createBuffer = (data, itemSize, type = webGLContext.ARRAY_BUFFER) => {
  const buffer = webGLContext.createBuffer();
  webGLContext.bindBuffer(type, buffer);
  webGLContext.bufferData(type, data, webGLContext.STATIC_DRAW);
  buffer.itemSize = itemSize;
  buffer.numItems = data.length / itemSize;
  return buffer;
};

const loadMesh = async () => {
  try {
    const response = await fetch(meshFile);
    if (!response.ok) throw new Error(`Failed to load ${meshFile}`);
    const data = await response.json();
    meshVertexBuffer = createBuffer(new Float32Array(data.vertexPositions), 3);
    meshNormalBuffer = createBuffer(new Float32Array(data.vertexNormals), 3);
    meshTexBuffer = createBuffer(new Float32Array(data.vertexTextureCoords), 2);
    meshIndexBuffer = createBuffer(
      new Uint32Array(data.indices),
      1,
      webGLContext.ELEMENT_ARRAY_BUFFER
    );
    initializeCubeMap();
  } catch (e) {
    console.error("Mesh loading failed:", e.message);
  }
};

const generateSphereGeometry = (slices, stacks, radius) => {
  sphereVertices = [];
  sphereNormals = [];
  sphereTexCoords = [];
  sphereIndices = [];

  for (let i = 0; i <= slices; i++) {
    const angle = (i * Math.PI) / slices;
    const sinAngle = Math.sin(angle);
    const cosAngle = Math.cos(angle);
    for (let j = 0; j <= stacks; j++) {
      const phi = (j * 2 * Math.PI) / stacks;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      const x = cosPhi * sinAngle;
      const y = cosAngle;
      const z = sinPhi * sinAngle;
      const u = 1 - j / stacks;
      const v = 1 - i / slices;
      sphereVertices.push(radius * x, radius * y, radius * z);
      sphereNormals.push(x, y, z);
      sphereTexCoords.push(u, v);
    }
  }

  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < stacks; j++) {
      const id1 = i * (stacks + 1) + j;
      const id2 = id1 + stacks + 1;
      sphereIndices.push(id1, id2, id1 + 1, id2, id2 + 1, id1 + 1);
    }
  }
};

const initializeSphereBuffers = () => {
  generateSphereGeometry(50, 50, 1.0);
  sphereVertexBuffer = createBuffer(new Float32Array(sphereVertices), 3);
  sphereIndexBuffer = createBuffer(
    new Uint32Array(sphereIndices),
    1,
    webGLContext.ELEMENT_ARRAY_BUFFER
  );
  sphereNormalBuffer = createBuffer(new Float32Array(sphereNormals), 3);
  sphereTexBuffer = createBuffer(new Float32Array(sphereTexCoords), 2);
};

const initializeCubeBuffers = () => {
  const cubeData = {
    vertices: new Float32Array([
      -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5, -0.5,
      -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5,
      -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, -0.5,
      0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
      0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, -0.5, -0.5, -0.5, -0.5, 0.5,
      -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
    ]),
    normals: new Float32Array([
      0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
      -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0, 0.0,
      1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
      0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
      0.0, 1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
      0.0, 0.0,
    ]),
    texCoords: new Float32Array([
      0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0,
      1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0,
      0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0,
      1.0, 0.0, 1.0,
    ]),
    indices: new Uint16Array([
      0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12,
      14, 15, 16, 17, 18, 16, 18, 19, 20, 21, 22, 20, 22, 23,
    ]),
  };

  cubeVertexBuffer = createBuffer(cubeData.vertices, 3);
  cubeNormalBuffer = createBuffer(cubeData.normals, 3);
  cubeTexBuffer = createBuffer(cubeData.texCoords, 2);
  cubeIndexBuffer = createBuffer(
    cubeData.indices,
    1,
    webGLContext.ELEMENT_ARRAY_BUFFER
  );
};

const initializeQuadBuffers = () => {
  quadVertexBuffer = createBuffer(
    new Float32Array([0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5]),
    2
  );
  quadTexBuffer = createBuffer(
    new Float32Array([1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0]),
    2
  );
  quadIndexBuffer = createBuffer(
    new Uint16Array([0, 1, 2, 0, 2, 3]),
    1,
    webGLContext.ELEMENT_ARRAY_BUFFER
  );
};

const initializeCubeMap = () => {
  const cubeFaces = [
    { target: webGLContext.TEXTURE_CUBE_MAP_POSITIVE_X, url: "posx.jpg" },
    { target: webGLContext.TEXTURE_CUBE_MAP_NEGATIVE_X, url: "negx.jpg" },
    { target: webGLContext.TEXTURE_CUBE_MAP_POSITIVE_Y, url: "posy.jpg" },
    { target: webGLContext.TEXTURE_CUBE_MAP_NEGATIVE_Y, url: "negy.jpg" },
    { target: webGLContext.TEXTURE_CUBE_MAP_POSITIVE_Z, url: "posz.jpg" },
    { target: webGLContext.TEXTURE_CUBE_MAP_NEGATIVE_Z, url: "negz.jpg" },
  ];

  cubeMapTexture = webGLContext.createTexture();
  webGLContext.bindTexture(webGLContext.TEXTURE_CUBE_MAP, cubeMapTexture);
  cubeFaces.forEach(({ target }) => {
    webGLContext.texImage2D(
      target,
      0,
      webGLContext.RGB,
      512,
      512,
      0,
      webGLContext.RGB,
      webGLContext.UNSIGNED_BYTE,
      null
    );
  });

  webGLContext.texParameteri(
    webGLContext.TEXTURE_CUBE_MAP,
    webGLContext.TEXTURE_MIN_FILTER,
    webGLContext.LINEAR_MIPMAP_LINEAR
  );
  webGLContext.texParameteri(
    webGLContext.TEXTURE_CUBE_MAP,
    webGLContext.TEXTURE_MAG_FILTER,
    webGLContext.LINEAR
  );
  let loadedCount = 0;
  cubeFaces.forEach(({ target, url }) => {
    const img = new Image();
    img.src = url;
    img.onload = () => {
      webGLContext.bindTexture(webGLContext.TEXTURE_CUBE_MAP, cubeMapTexture);
      webGLContext.texImage2D(
        target,
        0,
        webGLContext.RGB,
        webGLContext.RGB,
        webGLContext.UNSIGNED_BYTE,
        img
      );
      loadedCount++;
      if (loadedCount === 6) {
        webGLContext.generateMipmap(webGLContext.TEXTURE_CUBE_MAP);
        renderScene();
      }
    };
    img.onerror = () => console.error(`Failed to load cubemap texture: ${url}`);
  });
};

const loadTexture = async (url, useAlpha) => {
  try {
    const img = new Image();
    img.src = url;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error(`Failed to load texture: ${url}`));
    });
    const tex = webGLContext.createTexture();
    webGLContext.bindTexture(webGLContext.TEXTURE_2D, tex);
    webGLContext.texImage2D(
      webGLContext.TEXTURE_2D,
      0,
      useAlpha ? webGLContext.RGBA : webGLContext.RGB,
      useAlpha ? webGLContext.RGBA : webGLContext.RGB,
      webGLContext.UNSIGNED_BYTE,
      img
    );
    webGLContext.generateMipmap(webGLContext.TEXTURE_2D);
    webGLContext.texParameteri(
      webGLContext.TEXTURE_2D,
      webGLContext.TEXTURE_MAG_FILTER,
      webGLContext.LINEAR
    );
    webGLContext.texParameteri(
      webGLContext.TEXTURE_2D,
      webGLContext.TEXTURE_MIN_FILTER,
      webGLContext.LINEAR_MIPMAP_LINEAR
    );
    return tex;
  } catch (e) {
    console.error(e.message);
    return null;
  }
};

const initializeTextures = async () => {
  earthTexture = await loadTexture("earthmap.jpg", 0);
  fenceTexture = await loadTexture("fence_alpha.png", 1);
  woodTexture = await loadTexture("wood_texture.jpg", 0);
  posXTexture = await loadTexture("posx.jpg", 0);
  negXTexture = await loadTexture("negx.jpg", 0);
  posYTexture = await loadTexture("posy.jpg", 0);
  negYTexture = await loadTexture("negy.jpg", 0);
  posZTexture = await loadTexture("posz.jpg", 0);
  negZTexture = await loadTexture("negz.jpg", 0);
};

const setUniforms = (color) => {
  webGLContext.uniform4fv(uniformDiffuseColor, color);
  webGLContext.uniform3fv(uniformCameraPos, camera.position);
  webGLContext.uniform1i(uniformTextureFlag, textureFlag);
  webGLContext.uniform1i(uniformAlphaFlag, alphaFlag);
  webGLContext.uniform1i(uniformRefractFlag, refractFlag);
  webGLContext.uniform1f(uniformBlendFraction, blendFraction);
  webGLContext.uniform3fv(uniformLightPosition, light.position);
  webGLContext.uniform1f(uniformSpecularAlpha, light.specularAlpha);
  webGLContext.uniform1f(uniformAmbientFactor, light.ambient);
  webGLContext.uniform1f(uniformLightIntensity, light.intensity);
  webGLContext.uniformMatrix4fv(uniformModelMatrix, false, modelMatrix);
  webGLContext.uniformMatrix4fv(uniformViewMatrix, false, viewMatrix);
  webGLContext.uniformMatrix4fv(uniformProjMatrix, false, projMatrix);
  webGLContext.activeTexture(webGLContext.TEXTURE0);
  webGLContext.bindTexture(webGLContext.TEXTURE_CUBE_MAP, cubeMapTexture);
  webGLContext.uniform1i(uniformEnvCubeMap, 0);
  webGLContext.activeTexture(webGLContext.TEXTURE1);
  webGLContext.bindTexture(webGLContext.TEXTURE_2D, sampleTexture);
  webGLContext.uniform1i(uniformBaseTexture, 1);
};

const renderMesh = (color) => {
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, meshVertexBuffer);
  webGLContext.vertexAttribPointer(
    attribPosition,
    meshVertexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, meshNormalBuffer);
  webGLContext.vertexAttribPointer(
    attribNormal,
    meshNormalBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, meshTexBuffer);
  webGLContext.vertexAttribPointer(
    attribTexCoord,
    meshTexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ELEMENT_ARRAY_BUFFER, meshIndexBuffer);
  setUniforms(color);
  webGLContext.drawElements(
    webGLContext.TRIANGLES,
    meshIndexBuffer.numItems,
    webGLContext.UNSIGNED_INT,
    0
  );
};

const renderSphere = (color) => {
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, sphereVertexBuffer);
  webGLContext.vertexAttribPointer(
    attribPosition,
    sphereVertexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, sphereNormalBuffer);
  webGLContext.vertexAttribPointer(
    attribNormal,
    sphereNormalBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, sphereTexBuffer);
  webGLContext.vertexAttribPointer(
    attribTexCoord,
    sphereTexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
  setUniforms(color);
  webGLContext.drawElements(
    webGLContext.TRIANGLES,
    sphereIndexBuffer.numItems,
    webGLContext.UNSIGNED_INT,
    0
  );
};

const renderCube = (color) => {
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, cubeVertexBuffer);
  webGLContext.vertexAttribPointer(
    attribPosition,
    cubeVertexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, cubeNormalBuffer);
  webGLContext.vertexAttribPointer(
    attribNormal,
    cubeNormalBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, cubeTexBuffer);
  webGLContext.vertexAttribPointer(
    attribTexCoord,
    cubeTexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ELEMENT_ARRAY_BUFFER, cubeIndexBuffer);
  setUniforms(color);
  webGLContext.drawElements(
    webGLContext.TRIANGLES,
    cubeIndexBuffer.numItems,
    webGLContext.UNSIGNED_SHORT,
    0
  );
};

const renderQuad = (color) => {
  webGLContext.disableVertexAttribArray(attribNormal);
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, quadVertexBuffer);
  webGLContext.vertexAttribPointer(
    attribPosition,
    quadVertexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ARRAY_BUFFER, quadTexBuffer);
  webGLContext.vertexAttribPointer(
    attribTexCoord,
    quadTexBuffer.itemSize,
    webGLContext.FLOAT,
    false,
    0,
    0
  );
  webGLContext.bindBuffer(webGLContext.ELEMENT_ARRAY_BUFFER, quadIndexBuffer);
  setUniforms(color);
  webGLContext.drawElements(
    webGLContext.TRIANGLES,
    quadIndexBuffer.numItems,
    webGLContext.UNSIGNED_SHORT,
    0
  );

  webGLContext.enableVertexAttribArray(attribNormal);
};

const setupScene = () => {
  webGLContext.viewport(
    0,
    0,
    webGLContext.viewportWidth,
    webGLContext.viewportHeight
  );
  if (animationFrame) window.cancelAnimationFrame(animationFrame);
  webGLContext.clearColor(0.8, 0.8, 0.8, 1.0);
  webGLContext.clear(
    webGLContext.COLOR_BUFFER_BIT | webGLContext.DEPTH_BUFFER_BIT
  );
  webGLContext.enable(webGLContext.DEPTH_TEST);
};

const renderBackground = () => {
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [0, 0, -15]);
  mat4.rotate(modelMatrix, Math.PI, [0, 1, 0]);
  modelMatrix = mat4.scale(modelMatrix, [
    BACKGROUND_SCALE,
    BACKGROUND_SCALE,
    1,
  ]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = negZTexture;
  renderQuad([0, 0, 0.4, 1]);
  modelMatrix = popTransform(transformStack);

  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [-15, 0, 0]);
  mat4.rotate(modelMatrix, -Math.PI / 2, [0, 1, 0]);
  modelMatrix = mat4.scale(modelMatrix, [
    BACKGROUND_SCALE,
    BACKGROUND_SCALE,
    1,
  ]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = negXTexture;
  renderQuad([0, 0, 0.4, 1]);
  modelMatrix = popTransform(transformStack);

  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [15, 0, 0]);
  mat4.rotate(modelMatrix, Math.PI / 2, [0, 1, 0]);
  modelMatrix = mat4.scale(modelMatrix, [
    BACKGROUND_SCALE,
    BACKGROUND_SCALE,
    1,
  ]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = posXTexture;
  renderQuad([0, 0, 0.4, 1]);
  modelMatrix = popTransform(transformStack);

  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [0, 15, 0]);
  mat4.rotate(modelMatrix, -Math.PI / 2, [1, 0, 0]);
  modelMatrix = mat4.scale(modelMatrix, [
    BACKGROUND_SCALE,
    BACKGROUND_SCALE,
    1,
  ]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = posYTexture;
  renderQuad([0, 0, 0.4, 1]);
  modelMatrix = popTransform(transformStack);

  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [0, -15, 0]);
  mat4.rotate(modelMatrix, Math.PI / 2, [1, 0, 0]);
  modelMatrix = mat4.scale(modelMatrix, [
    BACKGROUND_SCALE,
    BACKGROUND_SCALE,
    1,
  ]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = negYTexture;
  renderQuad([0, 0, 0.4, 1]);
  modelMatrix = popTransform(transformStack);

  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [0, 0, 15]);
  modelMatrix = mat4.scale(modelMatrix, [
    BACKGROUND_SCALE,
    BACKGROUND_SCALE,
    1,
  ]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = posZTexture;
  renderQuad([0, 0, 0.4, 1]);
  modelMatrix = popTransform(transformStack);
};

const animateScene = () => {
  setupScene();
  camera.position = [
    -4 * Math.sin(degToRad(rotationDegree)),
    1.0,
    4 * Math.cos(degToRad(rotationDegree)),
  ];
  rotationDegree = (rotationDegree + 0.2) % 360.0;
  mat4.identity(modelMatrix);
  mat4.identity(viewMatrix);
  mat4.lookAt(camera.position, camera.coi, camera.up, viewMatrix);
  mat4.identity(projMatrix);
  mat4.perspective(FOV, 1.0, NEAR_PLANE, FAR_PLANE, projMatrix);
  renderBackground();

  modelMatrix = mat4.rotate(modelMatrix, degToRad(rotationZ), [0, 1, 0]);
  mat4.rotate(modelMatrix, degToRad(rotationY), [1, 0, 0]);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [0, 0.48, -0.3]);
  modelMatrix = mat4.scale(modelMatrix, [MESH_SCALE, MESH_SCALE, MESH_SCALE]);
  textureFlag = 0;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0.0;
  renderMesh([0, 0, 1, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [1.0, 0.0, 1.0]);
  mat4.rotate(modelMatrix, degToRad(64), [0, 1, 0]);
  modelMatrix = mat4.scale(modelMatrix, [CUBE_SCALE, CUBE_SCALE, CUBE_SCALE]);
  textureFlag = 1;
  alphaFlag = 1;
  refractFlag = 0;
  blendFraction = 0.0;
  sampleTexture = fenceTexture;
  renderCube([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [1.0, -0.05, 1.0]);
  modelMatrix = mat4.scale(modelMatrix, [0.25, 0.25, 0.25]);
  textureFlag = 0;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0.4;
  renderSphere([0.1, 0, 0.1, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [-0.25, 0.08, 1.4]);
  modelMatrix = mat4.scale(modelMatrix, [
    SPHERE_SCALE,
    SPHERE_SCALE,
    SPHERE_SCALE,
  ]);
  textureFlag = 1;
  alphaFlag = -1;
  refractFlag = 0;
  blendFraction = 0.5;
  sampleTexture = earthTexture;
  renderSphere([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [-1.4, 0.2, 1.2]);
  mat4.rotate(modelMatrix, degToRad(-25), [0, 1, 0]);
  modelMatrix = mat4.scale(modelMatrix, [0.5, 1.2, 0.1]);
  textureFlag = 0;
  alphaFlag = 0;
  refractFlag = 1;
  blendFraction = 0;
  renderCube([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [0, -0.4, 0]);
  mat4.rotate(modelMatrix, Math.PI, [1, 0, 0]);
  modelMatrix = mat4.scale(modelMatrix, [3.5, 0.1, 2.3]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = woodTexture;
  renderSphere([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [2.0, -1.9, 1.0]);
  modelMatrix = mat4.scale(modelMatrix, [0.2, 3.0, 0.2]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = woodTexture;
  renderCube([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [-2.0, -1.9, 1.0]);
  modelMatrix = mat4.scale(modelMatrix, [0.2, 3.0, 0.2]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = woodTexture;
  renderCube([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [-2.0, -1.9, -1.0]);
  modelMatrix = mat4.scale(modelMatrix, [0.2, 3.0, 0.2]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = woodTexture;
  renderCube([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  pushTransform(transformStack, modelMatrix);
  modelMatrix = mat4.translate(modelMatrix, [2.0, -1.9, -1.0]);
  modelMatrix = mat4.scale(modelMatrix, [0.2, 3.0, 0.2]);
  textureFlag = 1;
  alphaFlag = 0;
  refractFlag = 0;
  blendFraction = 0;
  sampleTexture = woodTexture;
  renderCube([0, 0, 0.4, 1]);

  modelMatrix = popTransform(transformStack);
  animationFrame = window.requestAnimationFrame(animateScene);
};

const renderScene = () => {
  animateScene();
};

const handleMouseInteraction = (event) => {
  const isInCanvas =
    event.layerX <= sceneCanvas.width &&
    event.layerX >= 0 &&
    event.layerY <= sceneCanvas.height &&
    event.layerY >= 0;
  if (event.type === "mousedown" && isInCanvas) {
    prevMouseX = event.clientX;
    prevMouseY = sceneCanvas.height - event.clientY;
    sceneCanvas.addEventListener("mousemove", handleMouseInteraction);
    sceneCanvas.addEventListener("mouseup", handleMouseInteraction);
    sceneCanvas.addEventListener("mouseout", handleMouseInteraction);
  } else if (event.type === "mousemove" && isInCanvas) {
    const mouseX = event.clientX;
    const diffX = mouseX - prevMouseX;
    rotationZ += diffX / 15;
    prevMouseX = mouseX;
    const mouseY = sceneCanvas.height - event.clientY;
    const diffY = mouseY - prevMouseY;
    rotationY -= diffY / 15;
    prevMouseY = mouseY;
    renderScene();
  } else if (event.type === "mouseup" || event.type === "mouseout") {
    sceneCanvas.removeEventListener("mousemove", handleMouseInteraction);
    sceneCanvas.removeEventListener("mouseup", handleMouseInteraction);
    sceneCanvas.removeEventListener("mouseout", handleMouseInteraction);
  }
};

const webGLStart = async () => {
  sceneCanvas = document.getElementById("sceneCanvas");
  sceneCanvas.addEventListener("mousedown", handleMouseInteraction);

  if (!initializeWebGLContext(sceneCanvas)) return;
  const shaderProgram = initializeShaders(vertexShaderSrc, fragmentShaderSrc);
  if (!shaderProgram) {
    console.error("Shader initialization failed");
    return;
  }

  attribPosition = webGLContext.getAttribLocation(
    shaderProgram,
    "vertPosition"
  );
  attribNormal = webGLContext.getAttribLocation(shaderProgram, "vertNormal");
  attribTexCoord = webGLContext.getAttribLocation(
    shaderProgram,
    "vertTexCoord"
  );
  uniformModelMatrix = webGLContext.getUniformLocation(
    shaderProgram,
    "modelMat"
  );
  uniformProjMatrix = webGLContext.getUniformLocation(shaderProgram, "projMat");
  uniformViewMatrix = webGLContext.getUniformLocation(shaderProgram, "viewMat");
  uniformDiffuseColor = webGLContext.getUniformLocation(
    shaderProgram,
    "diffuseColor"
  );
  uniformCameraPos = webGLContext.getUniformLocation(
    shaderProgram,
    "cameraPos"
  );
  uniformLightPosition = webGLContext.getUniformLocation(
    shaderProgram,
    "lightPosition"
  );
  uniformAmbientFactor = webGLContext.getUniformLocation(
    shaderProgram,
    "ambientFactor"
  );
  uniformSpecularAlpha = webGLContext.getUniformLocation(
    shaderProgram,
    "specularAlpha"
  );
  uniformLightIntensity = webGLContext.getUniformLocation(
    shaderProgram,
    "lightIntensity"
  );
  uniformTextureFlag = webGLContext.getUniformLocation(
    shaderProgram,
    "texFlag"
  );
  uniformAlphaFlag = webGLContext.getUniformLocation(
    shaderProgram,
    "alphaFlag"
  );
  uniformRefractFlag = webGLContext.getUniformLocation(
    shaderProgram,
    "refractFlag"
  );
  uniformBlendFraction = webGLContext.getUniformLocation(
    shaderProgram,
    "blendFraction"
  );
  uniformBaseTexture = webGLContext.getUniformLocation(
    shaderProgram,
    "baseTexture"
  );
  uniformEnvCubeMap = webGLContext.getUniformLocation(
    shaderProgram,
    "envCubeMap"
  );

  webGLContext.enableVertexAttribArray(attribPosition);
  webGLContext.enableVertexAttribArray(attribNormal);
  webGLContext.enableVertexAttribArray(attribTexCoord);

  initializeSphereBuffers();
  initializeCubeBuffers();
  initializeQuadBuffers();

  await initializeTextures();
  await loadMesh();
};

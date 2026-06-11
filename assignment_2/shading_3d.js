var gl;
var canvas;

var matrixStack = [];

var vMatrix = mat4.create(); // view matrix
var mMatrix = mat4.create(); // model matrix
var pMatrix = mat4.create(); // projection matrix

var aPositionLocation;
var aNormalLocation;
var uVMatrixLocation;
var uMMatrixLocation;
var uPMatrixLocation;
var uColorLocation;
var uLightPosLocation;
var uAlphaSpecularLocation;
var uAmbientLocation;
var uIntensityLocation;

var buf;
var indexBuf;
var cubeNormalBuf;
var spBuf;
var spIndexBuf;
var spNormalBuf;

var spVerts = [];
var spIndicies = [];
var spNormals = [];

var eyePos = [0.0, 0.0, 2.0];
var COI = [0.0, 0.0, 0.0];
var viewUp = [0.0, 1.0, 0.0];

var LightPos = [3,4,4];
var Intensity = 1.0;
var Ambient = 0.2;
var AlphaSpecular = 25.0;

var lightSlider;
var zoomSlider;
var LightSlider;
var ZoomSlider;

var degree1V1 = 0.0;
var degree0V1 = 0.0;
var degree1V2 = -10.0;
var degree0V2 = 0.0;
var degree1V3 = 10.0;
var degree0V3 = 25.0;
var prevMouseX1 = 0.0;
var prevMouseY1 = 0.0;
var prevMouseX2 = 0.0;
var prevMouseY2 = 0.0;
var prevMouseX3 = 0.0;
var prevMouseY3 = 0.0;

// Store shader programs
var flatShaderProgram;
var gouraudShaderProgram;
var phongShaderProgram;

const flatVertexShaderCode = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;
out vec3 viewSpacePosition;
out mat4 viewMatrix;

void main() {
  mat4 projectionModelView;
  projectionModelView=uPMatrix*uVMatrix*uMMatrix;
  gl_Position = projectionModelView*vec4(aPosition,1.0);
  gl_PointSize=5.0;

  mat4 ModelView;
  ModelView = uVMatrix*uMMatrix;
  viewSpacePosition = (ModelView*vec4(aPosition,1.0)).xyz;

  viewMatrix = uVMatrix;
}`;

const flatFragmentShaderCode = `#version 300 es
precision mediump float;
in vec3 viewSpacePosition;
in mat4 viewMatrix;

uniform vec4 color;
uniform vec3 uLightPos;
uniform float uAlphaSpecular;
uniform float uAmbient;
uniform float uIntensity;

out vec4 fragColor;

void main() {
    vec3 viewSpaceLight = (viewMatrix*vec4(uLightPos,1.0)).xyz;
    vec3 L = normalize(viewSpaceLight - viewSpacePosition);
    vec3 n = normalize(cross(dFdx(viewSpacePosition), dFdy(viewSpacePosition)));
    vec3 v = normalize(-viewSpacePosition);
    vec3 r = normalize(reflect(-L,n));

    float diffuse = uIntensity*max(dot(L,n),0.0);
    float specular = uIntensity*pow(max(dot(v,r),0.0),uAlphaSpecular);
    float ambient = uIntensity*uAmbient;

    vec3 finalColor = diffuse*(color.rgb) + specular*(vec3(1,1,1)) + ambient*(color.rgb);

    fragColor = vec4(finalColor, 1.0);
}`;

const GouraudVertexShaderCode = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;
uniform vec4 color;
uniform vec3 uLightPos;
uniform float uAlphaSpecular;
uniform float uAmbient;
uniform float uIntensity;
out vec4 aColor;

void main() {
  mat4 projectionModelView;
  projectionModelView=uPMatrix*uVMatrix*uMMatrix;
  gl_Position = projectionModelView*vec4(aPosition,1.0);
  gl_PointSize= 5.0;

  mat4 ModelView;
  ModelView = uVMatrix*uMMatrix;
  vec3 viewSpacePosition = (ModelView*vec4(aPosition,1.0)).xyz;

  mat4 NormalTransf;
  NormalTransf = transpose(inverse(ModelView));
  vec3 viewSpaceNormal = (NormalTransf*vec4(aNormal,1.0)).xyz;

  vec3 viewSpaceLight = (uVMatrix*vec4(uLightPos,1.0)).xyz;
    vec3 L = normalize(viewSpaceLight - viewSpacePosition);
    vec3 n = normalize(viewSpaceNormal);
    vec3 v = normalize(-viewSpacePosition);
    vec3 r = normalize(reflect(-L,n));

    float diffuse = uIntensity*max(dot(L,n),0.0);
    float specular = uIntensity*pow(max(dot(v,r),0.0),uAlphaSpecular);
    float ambient = uIntensity*uAmbient;

    vec3 finalColor = diffuse*(color.rgb) + specular*(vec3(1,1,1)) + ambient*(color.rgb);

  aColor = vec4(finalColor, 1.0);
}`;

const GouraudFragmentShaderCode = `#version 300 es
precision mediump float;
in vec4 aColor;
out vec4 fragColor;

void main() {
  fragColor = aColor;
}`;

const PhongVertexShaderCode = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;
out vec3 viewSpacePosition;
out vec3 viewSpaceNormal;
out mat4 viewMatrix;

void main() {
  mat4 projectionModelView;
  projectionModelView=uPMatrix*uVMatrix*uMMatrix;
  gl_Position = projectionModelView*vec4(aPosition,1.0);
  gl_PointSize= 5.0;

  mat4 ModelView;
  ModelView = uVMatrix*uMMatrix;
  viewSpacePosition = (ModelView*vec4(aPosition,1.0)).xyz;

  mat4 NormalTransf;
  NormalTransf = transpose(inverse(ModelView));
  viewSpaceNormal = (NormalTransf*vec4(aNormal,1.0)).xyz;

  viewMatrix = uVMatrix;
}`;

const PhongFragmentShaderCode = `#version 300 es
precision mediump float;
in vec3 viewSpacePosition;
in vec3 viewSpaceNormal;
in mat4 viewMatrix;
uniform vec4 color;
uniform vec3 uLightPos;
uniform float uAlphaSpecular;
uniform float uAmbient;
uniform float uIntensity;

out vec4 fragColor;

void main() {
    vec3 viewSpaceLight = (viewMatrix*vec4(uLightPos,1.0)).xyz;
    vec3 L = normalize(viewSpaceLight - viewSpacePosition);
    vec3 n = normalize(viewSpaceNormal);
    vec3 v = normalize(-viewSpacePosition);
    vec3 r = normalize(reflect(-L,n));

    float diffuse = uIntensity*max(dot(L,n),0.0);
    float specular = uIntensity*pow(max(dot(v,r),0.0),uAlphaSpecular);
    float ambient = uIntensity*uAmbient;

    vec3 finalColor = diffuse*(color.rgb) + specular*(vec3(1,1,1)) + ambient*(color.rgb);

  fragColor = vec4(finalColor, 1.0);
}`;

function pushMatrix(stack, m) {
  //necessary because javascript only does shallow push
  var copy = mat4.create(m);
  stack.push(copy);
}

function popMatrix(stack) {
  if (stack.length > 0) return stack.pop();
  else console.log("stack has no matrix to pop!");
}

function degToRad(degrees) {
  return (degrees * Math.PI) / 180;
}

function vertexShaderSetup(vertexShaderCode) {
  var shader = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(shader, vertexShaderCode);
  gl.compileShader(shader);
  // Error check whether the shader is compiled correctly
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Vertex shader compilation error:', gl.getShaderInfoLog(shader));
    alert('Vertex shader compilation failed: ' + gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function fragmentShaderSetup(fragShaderCode) {
  var shader = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(shader, fragShaderCode);
  gl.compileShader(shader);
  // Error check whether the shader is compiled correctly
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Fragment shader compilation error:', gl.getShaderInfoLog(shader));
    alert('Fragment shader compilation failed: ' + gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function initShaders(vertexShaderCode, fragShaderCode) {
  var shaderProgram = gl.createProgram();

  var vertexShader = vertexShaderSetup(vertexShaderCode);
  var fragmentShader = fragmentShaderSetup(fragShaderCode);

  // attach the shaders
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  //link the shader program
  gl.linkProgram(shaderProgram);

  // check for compilation and linking status
  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    console.error('Shader program linking failed:', gl.getProgramInfoLog(shaderProgram));
    console.log(gl.getShaderInfoLog(vertexShader));
    console.log(gl.getShaderInfoLog(fragmentShader));
    return null;
  }

  return shaderProgram;
}

function initAllShaders() {
  flatShaderProgram = initShaders(flatVertexShaderCode, flatFragmentShaderCode);
  gouraudShaderProgram = initShaders(GouraudVertexShaderCode, GouraudFragmentShaderCode);
  phongShaderProgram = initShaders(PhongVertexShaderCode, PhongFragmentShaderCode);
}

function initGL(canvas) {
  try {
    gl = canvas.getContext("webgl2"); // the graphics webgl2 context
    gl.viewportWidth = canvas.width; // the width of the canvas
    gl.viewportHeight = canvas.height; // the height
  } catch (e) {
    console.error('WebGL context creation failed:', e);
  }
  if (!gl) {
    alert("WebGL initialization failed");
  }
}

function initSphere(nslices, nstacks, radius) {
  var theta1, theta2;

  for (var i = 0; i < nslices; i++) {
    spVerts.push(0);
    spVerts.push(-radius);
    spVerts.push(0);

    spNormals.push(0);
    spNormals.push(-1.0);
    spNormals.push(0);
  }

  for (var j = 1; j < nstacks - 1; j++) {
    theta1 = (j * 2 * Math.PI) / nslices - Math.PI / 2;
    for (var i = 0; i < nslices; i++) {
      theta2 = (i * 2 * Math.PI) / nslices;
      spVerts.push(radius * Math.cos(theta1) * Math.cos(theta2));
      spVerts.push(radius * Math.sin(theta1));
      spVerts.push(radius * Math.cos(theta1) * Math.sin(theta2));

      spNormals.push(Math.cos(theta1) * Math.cos(theta2));
      spNormals.push(Math.sin(theta1));
      spNormals.push(Math.cos(theta1) * Math.sin(theta2));
    }
  }

  for (var i = 0; i < nslices; i++) {
    spVerts.push(0);
    spVerts.push(radius);
    spVerts.push(0);

    spNormals.push(0);
    spNormals.push(1.0);
    spNormals.push(0);
  }

  // setup the connectivity and indices
  for (var j = 0; j < nstacks - 1; j++)
    for (var i = 0; i <= nslices; i++) {
      var mi = i % nslices;
      var mi2 = (i + 1) % nslices;
      var idx = (j + 1) * nslices + mi;
      var idx2 = j * nslices + mi;
      var idx3 = j * nslices + mi2;
      var idx4 = (j + 1) * nslices + mi;
      var idx5 = j * nslices + mi2;
      var idx6 = (j + 1) * nslices + mi2;

      spIndicies.push(idx);
      spIndicies.push(idx2);
      spIndicies.push(idx3);
      spIndicies.push(idx4);
      spIndicies.push(idx5);
      spIndicies.push(idx6);
    }
}

function initSphereBuffer() {
  var nslices = 30; // use even number
  var nstacks = nslices / 2 + 1;
  var radius = 1.0;
  initSphere(nslices, nstacks, radius);

  spBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, spBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spVerts), gl.STATIC_DRAW);
  spBuf.itemSize = 3;
  spBuf.numItems = nslices * nstacks;

  spNormalBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, spNormalBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spNormals), gl.STATIC_DRAW);
  spNormalBuf.itemSize = 3;
  spNormalBuf.numItems = nslices * nstacks;

  spIndexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, spIndexBuf);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint32Array(spIndicies),
    gl.STATIC_DRAW
  );
  spIndexBuf.itemsize = 1;
  spIndexBuf.numItems = (nstacks - 1) * 6 * (nslices + 1);
}

function drawSphere(color) {
    gl.bindBuffer(gl.ARRAY_BUFFER, spBuf);
    gl.vertexAttribPointer(
      aPositionLocation,
      spBuf.itemSize,
      gl.FLOAT,
      false,
      0,
      0
    );
  
    gl.bindBuffer(gl.ARRAY_BUFFER, spNormalBuf);
    gl.vertexAttribPointer(
      aNormalLocation,
      spNormalBuf.itemSize,
      gl.FLOAT,
      false,
      0,
      0
    );
  
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, spIndexBuf);
  
    gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);
    gl.uniformMatrix4fv(uVMatrixLocation, false, vMatrix);
    gl.uniformMatrix4fv(uPMatrixLocation, false, pMatrix);
    gl.uniform3fv(uLightPosLocation, LightPos);
    gl.uniform1f(uAlphaSpecularLocation, AlphaSpecular);
    gl.uniform1f(uAmbientLocation, Ambient);
    gl.uniform1f(uIntensityLocation, Intensity);
    gl.uniform4fv(uColorLocation, color);
  
    gl.drawElements(gl.TRIANGLES, spIndexBuf.numItems, gl.UNSIGNED_INT, 0);
  }

function initCubeBuffer() {
  var vertices = [
    // Front face
    -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
    // Back face
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5,
    // Top face
    -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
    // Bottom face
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5,
    // Right face
    0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5,
    // Left face
    -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
  ];
  buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  buf.itemSize = 3;
  buf.numItems = vertices.length / 3;

  var normals = [
    // Front face
    0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
    // Back face
    0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
    // Top face
    0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
    // Bottom face
    0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
    // Right face
    1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
    // Left face
    -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
  ];
  cubeNormalBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cubeNormalBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
  cubeNormalBuf.itemSize = 3;
  cubeNormalBuf.numItems = normals.length / 3;


  var indices = [
    0,
    1,
    2,
    0,
    2,
    3, // Front face
    4,
    5,
    6,
    4,
    6,
    7, // Back face
    8,
    9,
    10,
    8,
    10,
    11, // Top face
    12,
    13,
    14,
    12,
    14,
    15, // Bottom face
    16,
    17,
    18,
    16,
    18,
    19, // Right face
    20,
    21,
    22,
    20,
    22,
    23, // Left face
  ];
  indexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuf);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array(indices),
    gl.STATIC_DRAW
  );
  indexBuf.itemSize = 1;
  indexBuf.numItems = indices.length;
}

function drawCube(color) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.vertexAttribPointer(
      aPositionLocation,
      buf.itemSize,
      gl.FLOAT,
      false,
      0,
      0
    );

    gl.bindBuffer(gl.ARRAY_BUFFER, cubeNormalBuf);
    gl.vertexAttribPointer(
      aNormalLocation,
      cubeNormalBuf.itemSize,
      gl.FLOAT,
      false,
      0,
      0
    );
  
    // draw elementary arrays - triangle indices
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuf);
  
    gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);
    gl.uniformMatrix4fv(uVMatrixLocation, false, vMatrix);
    gl.uniformMatrix4fv(uPMatrixLocation, false, pMatrix);
    gl.uniform4fv(uColorLocation, color);
    gl.uniform3fv(uLightPosLocation, LightPos);
    gl.uniform1f(uAlphaSpecularLocation, AlphaSpecular);
    gl.uniform1f(uAmbientLocation, Ambient);
    gl.uniform1f(uIntensityLocation, Intensity);
  
    gl.drawElements(gl.TRIANGLES, indexBuf.numItems, gl.UNSIGNED_SHORT, 0);
}

function setupShaderLocations(program) {
  aPositionLocation = gl.getAttribLocation(program, "aPosition");
  aNormalLocation = gl.getAttribLocation(program, "aNormal");
  uMMatrixLocation = gl.getUniformLocation(program, "uMMatrix");
  uVMatrixLocation = gl.getUniformLocation(program, "uVMatrix");
  uPMatrixLocation = gl.getUniformLocation(program, "uPMatrix");
  uLightPosLocation = gl.getUniformLocation(program, "uLightPos");
  uAmbientLocation = gl.getUniformLocation(program, "uAmbient");
  uAlphaSpecularLocation = gl.getUniformLocation(program, "uAlphaSpecular");
  uIntensityLocation = gl.getUniformLocation(program, "uIntensity");
  uColorLocation = gl.getUniformLocation(program, "color");
  
  gl.enableVertexAttribArray(aPositionLocation);
  gl.enableVertexAttribArray(aNormalLocation);
}

function drawViewPort1() {
     pushMatrix(matrixStack,mMatrix);
     mMatrix = mat4.translate(mMatrix, [0,-0.2,0]);
     mMatrix = mat4.rotate(mMatrix, degToRad(25), [0,1,0]);
     mMatrix = mat4.scale(mMatrix, [0.4,0.7,0.4]);
     drawCube([0.7,0.7,0.5,1]);
     mMatrix = popMatrix(matrixStack);
 
     pushMatrix(matrixStack, mMatrix);
     mMatrix = mat4.translate(mMatrix, [0,0.4,0]);
     mMatrix = mat4.scale(mMatrix, [0.25,0.25,0.25]);
     drawSphere([0.008,0.4745,0.67,1]);
     mMatrix = popMatrix(matrixStack);
}

function drawViewPort2() {
  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.2,-0.4,0]);
  mMatrix = mat4.scale(mMatrix, [0.3,0.3,0.3]);
  drawSphere([0.7,0.7,0.7,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [-0.2,-0.08,0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(-25),[0,0,1]);
  mMatrix = mat4.scale(mMatrix,[0.4,0.4,0.4]);
  drawCube([0,0.8,0,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [-0.035,0.28,0]);
  mMatrix = mat4.scale(mMatrix, [0.2,0.2,0.2]);
  drawSphere([0.7,0.7,0.7,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.17,0.5,0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(40),[0,0,1]);
  mMatrix = mat4.rotate(mMatrix, degToRad(10),[1,0,0]);
  mMatrix = mat4.scale(mMatrix,[0.2,0.2,0.2]);
  drawCube([0,0.8,0,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.05,0.64,0.05]);
  mMatrix = mat4.scale(mMatrix, [0.1,0.1,0.1]);
  drawSphere([0.7,0.7,0.7,1]);
  mMatrix = popMatrix(matrixStack);
}

function drawViewPort3() {
  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0,-0.5,0]);
  mMatrix = mat4.scale(mMatrix,[0.2,0.2,0.2]);
  drawSphere([0,0.75,0,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0,-0.29,0]);
  mMatrix = mat4.scale(mMatrix,[1.2,0.04,0.5]);
  drawCube([0.64,0.23,0.06,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [-0.45,-0.125,0]);
  mMatrix = mat4.scale(mMatrix,[0.15,0.15,0.15]);
  drawSphere([0.36,0.36,0.63,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.45,-0.125,0]);
  mMatrix = mat4.scale(mMatrix,[0.15,0.15,0.15]);
  drawSphere([0.2,0.49,0.49,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [-0.45,0.045,0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(90),[0,1,0]);
  mMatrix = mat4.scale(mMatrix,[0.8,0.04,0.3]);
  drawCube([0.7,0.7,0,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.45,0.045,0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(90),[0,1,0]);
  mMatrix = mat4.scale(mMatrix,[0.8,0.04,0.3]);
  drawCube([0.4,0.7,0.6,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [-0.45,0.21,0]);
  mMatrix = mat4.scale(mMatrix,[0.15,0.15,0.15]);
  drawSphere([0.8,0,0.8,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.45,0.21,0]);
  mMatrix = mat4.scale(mMatrix,[0.15,0.15,0.15]);
  drawSphere([0.7,0.55,0.3,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0,0.38,0]);
  mMatrix = mat4.scale(mMatrix,[1.2,0.04,0.5]);
  drawCube([0.64,0.23,0.06,1]);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0,0.59,0]);
  mMatrix = mat4.scale(mMatrix,[0.2,0.2,0.2]);
  drawSphere([0.63,0.63,0.76,1]);
  mMatrix = popMatrix(matrixStack);
}

function drawViewport(x, y, width, height, bgColor, shaderProgram, drawFunction, rotationX, rotationY) {
 gl.viewport(x, y, width, height);
 gl.scissor(x, y, width, height);
 gl.clearColor(bgColor[0], bgColor[1], bgColor[2], 1.0);
 gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
 
 gl.useProgram(shaderProgram);
 setupShaderLocations(shaderProgram);
 
 mat4.identity(mMatrix);
 mMatrix = mat4.rotate(mMatrix, degToRad(rotationY), [0, 1, 0]);
 mMatrix = mat4.rotate(mMatrix, degToRad(rotationX), [1, 0, 0]);
 
 drawFunction();
}

function drawScene() {
   gl.enable(gl.DEPTH_TEST);
   gl.enable(gl.SCISSOR_TEST);

   // set up the view matrix, multiply into the modelview matrix
   mat4.identity(vMatrix);
   vMatrix = mat4.lookAt(eyePos, COI, viewUp, vMatrix);
   
   //set up perspective projection matrix
   mat4.identity(pMatrix);
   mat4.perspective(50, 1.0, 0.1, 1000, pMatrix);

   // Draw three viewports with different shading techniques
   drawViewport(0, 0, 400, 400, [0.85, 0.85, 0.95], flatShaderProgram, drawViewPort1, degree1V1, degree0V1);
   drawViewport(400, 0, 400, 400, [0.95, 0.85, 0.85], gouraudShaderProgram, drawViewPort2, degree1V2, degree0V2);
   drawViewport(800, 0, 400, 400, [0.85, 0.95, 0.85], phongShaderProgram, drawViewPort3, degree1V3, degree0V3);
}

function getViewportIndex(x) {
 if (x >= 0 && x < 400) return 0;
 if (x >= 400 && x < 800) return 1;
 if (x >= 800 && x < 1200) return 2;
 return -1;
}

function onMouseDown(event) {
 document.addEventListener("mousemove", onMouseMove, false);
 document.addEventListener("mouseup", onMouseUp, false);
 document.addEventListener("mouseout", onMouseOut, false);

 var viewportIndex = getViewportIndex(event.layerX);
 
 if (viewportIndex === 0) {
   prevMouseX1 = event.clientX;
   prevMouseY1 = canvas.height - event.clientY;
 } else if (viewportIndex === 1) {
   prevMouseX2 = event.clientX;
   prevMouseY2 = canvas.height - event.clientY;
 } else if (viewportIndex === 2) {
   prevMouseX3 = event.clientX;
   prevMouseY3 = canvas.height - event.clientY;
 }
}

function onMouseMove(event) {
 var viewportIndex = getViewportIndex(event.layerX);
 
 if (viewportIndex === 0 && event.layerY >= 0 && event.layerY <= canvas.height) {
   var mouseX = event.clientX;
   var diffX1 = mouseX - prevMouseX1;
   prevMouseX1 = mouseX;
   degree0V1 = degree0V1 + diffX1 / 5;

   var mouseY = canvas.height - event.clientY;
   var diffY2 = mouseY - prevMouseY1;
   prevMouseY1 = mouseY;
   degree1V1 = degree1V1 - diffY2 / 5;

   drawScene();
 } else if (viewportIndex === 1 && event.layerY >= 0 && event.layerY <= canvas.height) {
   var mouseX = event.clientX;
   var diffX1 = mouseX - prevMouseX2;
   prevMouseX2 = mouseX;
   degree0V2 = degree0V2 + diffX1 / 5;

   var mouseY = canvas.height - event.clientY;
   var diffY2 = mouseY - prevMouseY2;
   prevMouseY2 = mouseY;
   degree1V2 = degree1V2 - diffY2 / 5;

   drawScene();
 } else if (viewportIndex === 2 && event.layerY >= 0 && event.layerY <= canvas.height) {
   var mouseX = event.clientX;
   var diffX1 = mouseX - prevMouseX3;
   prevMouseX3 = mouseX;
   degree0V3 = degree0V3 + diffX1 / 5;

   var mouseY = canvas.height - event.clientY;
   var diffY2 = mouseY - prevMouseY3;
   prevMouseY3 = mouseY;
   degree1V3 = degree1V3 - diffY2 / 5;

   drawScene();
 }
}

function onMouseUp(event) {
 document.removeEventListener("mousemove", onMouseMove, false);
 document.removeEventListener("mouseup", onMouseUp, false);
 document.removeEventListener("mouseout", onMouseOut, false);
}

function onMouseOut(event) {
 document.removeEventListener("mousemove", onMouseMove, false);
 document.removeEventListener("mouseup", onMouseUp, false);
 document.removeEventListener("mouseout", onMouseOut, false);
}

function lightSliderChanged() {
 if (LightSlider) {
   LightPos[0] = parseFloat(LightSlider.value);
   drawScene();
 }
}

function zoomSliderChanged() {
 if (ZoomSlider) {
   eyePos[2] = parseFloat(ZoomSlider.value);
   drawScene();
 }
}

function cleanup() {
 // Clean up buffers
 if (buf) gl.deleteBuffer(buf);
 if (indexBuf) gl.deleteBuffer(indexBuf);
 if (cubeNormalBuf) gl.deleteBuffer(cubeNormalBuf);
 if (spBuf) gl.deleteBuffer(spBuf);
 if (spIndexBuf) gl.deleteBuffer(spIndexBuf);
 if (spNormalBuf) gl.deleteBuffer(spNormalBuf);
 
 // Clean up shader programs
 if (flatShaderProgram) gl.deleteProgram(flatShaderProgram);
 if (gouraudShaderProgram) gl.deleteProgram(gouraudShaderProgram);
 if (phongShaderProgram) gl.deleteProgram(phongShaderProgram);
}

// entry point
function webGLStart() {
 try {
   canvas = document.getElementById("rendering_shading");
   if (!canvas) {
     throw new Error("Canvas element 'rendering_shading' not found");
   }
   
   document.addEventListener("mousedown", onMouseDown, false);
   initGL(canvas);

   if (!gl) {
     throw new Error("Failed to initialize WebGL context");
   }

   // Initialize all shader programs once
   initAllShaders();

   if (!flatShaderProgram || !gouraudShaderProgram || !phongShaderProgram) {
     throw new Error("Failed to initialize one or more shader programs");
   }

   // Setup slider event listeners
   LightSlider = document.getElementById("LightSlider");
   if (LightSlider) {
     LightSlider.addEventListener("input", lightSliderChanged);
   }

   ZoomSlider = document.getElementById("ZoomSlider");
   if (ZoomSlider) {
     ZoomSlider.addEventListener("input", zoomSliderChanged);
   }
  
   initSphereBuffer();
   initCubeBuffer();

   drawScene();

 } catch (error) {
   console.error("WebGL initialization failed:", error);
   alert("Failed to initialize WebGL application: " + error.message);
 }
}

// Add cleanup on page unload
if (typeof window !== 'undefined') {
 window.addEventListener('beforeunload', cleanup);
}
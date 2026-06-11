////////////////////////////////////////////////////////////////////////
// A simple WebGL program to draw simple 2D shapes.
//

var gl;
var color;
var matrixStack = [];
var animation;

// mMatrix is called the model matrix, transforms objects
// from local object space to world space.

var mMatrix = mat4.create();
var uMMatrixLocation;

var circleBuf;
var circleIndexBuf;

var sqVertexPositionBuffer;
var sqVertexIndexBuffer;

var triangleBuf;
var triangleIndexBuf;

var aPositionLocation;
var uColorLoc;

// for rotation of the windmill and sun
var moon_angle = 0;
var wind_mill_angle = 0;
var starScale = 0;
var starFlag = 1;

// for back and forth motion of the boats
var boat_1_dist = -0.81;
var boat_1_flag = 1;
var boat_2_dist = -0.12;
var boat_2_flag = 1;

var view = 3; // mode for drawing

const vertexShaderCode = `#version 300 es
in vec2 aPosition;
uniform mat4 uMMatrix;

void main() {
  gl_Position = uMMatrix*vec4(aPosition,0.0,1.0);
  gl_PointSize = 3.0;
}`;

const fragShaderCode = `#version 300 es
precision mediump float;
out vec4 fragColor;

uniform vec4 color;

void main() {
  fragColor = color;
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
  shader = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(shader, vertexShaderCode);
  gl.compileShader(shader);
  // Error check whether the shader is compiled correctly
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    alert(gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function fragmentShaderSetup(fragShaderCode) {
  shader = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(shader, fragShaderCode);
  gl.compileShader(shader);
  // Error check whether the shader is compiled correctly
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    alert(gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function initShaders() {
  shaderProgram = gl.createProgram();

  var vertexShader = vertexShaderSetup(vertexShaderCode);
  var fragmentShader = fragmentShaderSetup(fragShaderCode);

  // attach the shaders
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  //link the shader program
  gl.linkProgram(shaderProgram);

  // check for compilation and linking status
  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    console.log(gl.getShaderInfoLog(vertexShader));
    console.log(gl.getShaderInfoLog(fragmentShader));
  }

  //finally use the program.
  gl.useProgram(shaderProgram);

  return shaderProgram;
}

function initGL(canvas) {
  try {
    gl = canvas.getContext("webgl2"); // the graphics webgl2 context
    gl.viewportWidth = canvas.width; // the width of the canvas
    gl.viewportHeight = canvas.height; // the height
  } catch (e) {}
  if (!gl) {
    alert("WebGL initialization failed");
  }
}

function initSquareBuffer() {
  // buffer for point locations
  const sqVertices = new Float32Array([
    0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5,
  ]);
  sqVertexPositionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sqVertexPositionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, sqVertices, gl.STATIC_DRAW);
  sqVertexPositionBuffer.itemSize = 2;
  sqVertexPositionBuffer.numItems = 4;

  // buffer for point indices
  const sqIndices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  sqVertexIndexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sqVertexIndexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sqIndices, gl.STATIC_DRAW);
  sqVertexIndexBuffer.itemsize = 1;
  sqVertexIndexBuffer.numItems = 6;
}

function drawSquare(color, mMatrix) {
  gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);

  // buffer for point locations
  gl.bindBuffer(gl.ARRAY_BUFFER, sqVertexPositionBuffer);
  gl.vertexAttribPointer(
    aPositionLocation,
    sqVertexPositionBuffer.itemSize,
    gl.FLOAT,
    false,
    0,
    0
  );

  // buffer for point indices
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sqVertexIndexBuffer);

  gl.uniform4fv(uColorLoc, color);

  // now draw the square
  if (view == 1) {
    gl.drawElements(
      gl.POINTS,
      sqVertexIndexBuffer.numItems,
      gl.UNSIGNED_SHORT,
      0
    );
  } else if (view == 2) {
    gl.drawElements(
      gl.LINE_LOOP,
      sqVertexIndexBuffer.numItems,
      gl.UNSIGNED_SHORT,
      0
    );
  } else {
    gl.drawElements(
      gl.TRIANGLES,
      sqVertexIndexBuffer.numItems,
      gl.UNSIGNED_SHORT,
      0
    );
  }
}

function initTriangleBuffer() {
  // buffer for point locations
  const triangleVertices = new Float32Array([0.0, 0.5, -0.5, -0.5, 0.5, -0.5]);
  triangleBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangleBuf);
  gl.bufferData(gl.ARRAY_BUFFER, triangleVertices, gl.STATIC_DRAW);
  triangleBuf.itemSize = 2;
  triangleBuf.numItems = 3;

  // buffer for point indices
  const triangleIndices = new Uint16Array([0, 1, 2]);
  triangleIndexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangleIndexBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangleIndices, gl.STATIC_DRAW);
  triangleIndexBuf.itemsize = 1;
  triangleIndexBuf.numItems = 3;
}

function drawTriangle(color, mMatrix) {
  gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);

  // buffer for point locations
  gl.bindBuffer(gl.ARRAY_BUFFER, triangleBuf);
  gl.vertexAttribPointer(
    aPositionLocation,
    triangleBuf.itemSize,
    gl.FLOAT,
    false,
    0,
    0
  );

  // buffer for point indices
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangleIndexBuf);

  gl.uniform4fv(uColorLoc, color);

  // now draw the triangle
  if (view == 1) {
    gl.drawElements(gl.POINTS, triangleIndexBuf.numItems, gl.UNSIGNED_SHORT, 0);
  } else if (view == 2) {
    gl.drawElements(
      gl.LINE_LOOP,
      triangleIndexBuf.numItems,
      gl.UNSIGNED_SHORT,
      0
    );
  } else {
    gl.drawElements(
      gl.TRIANGLES,
      triangleIndexBuf.numItems,
      gl.UNSIGNED_SHORT,
      0
    );
  }
}

function initCircleBuffer() {
  // buffer for point locations
  const resolution = 75;
  let CirclePoints = new Float32Array(2 * (resolution + 1));
  CirclePoints[0] = 0.0;
  CirclePoints[1] = 0.0;
  for (let i = 0; i < resolution; i++) {
    CirclePoints[2 * (i + 1)] = Math.cos((i * 2 * Math.PI) / resolution);
    CirclePoints[2 * (i + 1) + 1] = Math.sin((i * 2 * Math.PI) / resolution);
  }
  circleBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, circleBuf);
  gl.bufferData(gl.ARRAY_BUFFER, CirclePoints, gl.STATIC_DRAW);
  circleBuf.itemSize = 2;
  circleBuf.numItems = resolution + 1;

  // buffer for point indices
  let circleIndices = new Uint16Array(3 * resolution);
  circleIndices[0] = 0;
  let j = 1;
  for (let i = 1; i < resolution; i++) {
    circleIndices[j++] = i;
    circleIndices[j++] = i + 1;
    circleIndices[j++] = 0;
  }
  circleIndices[j++] = resolution;
  circleIndices[j++] = 1;
  circleIndexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, circleIndexBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, circleIndices, gl.STATIC_DRAW);
  circleIndexBuf.itemsize = 1;
  circleIndexBuf.numItems = 3 * resolution;
}

function drawCircle(color, mMatrix) {
  gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);

  // buffer for point locations
  gl.bindBuffer(gl.ARRAY_BUFFER, circleBuf);
  gl.vertexAttribPointer(
    aPositionLocation,
    circleBuf.itemSize,
    gl.FLOAT,
    false,
    0,
    0
  );

  // buffer for point indices
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, circleIndexBuf);

  gl.uniform4fv(uColorLoc, color);

  // now draw the circle
  if (view == 1) {
    gl.drawElements(gl.POINTS, circleIndexBuf.numItems, gl.UNSIGNED_SHORT, 0);
  } else if (view == 2) {
    gl.drawElements(
      gl.LINE_LOOP,
      circleIndexBuf.numItems,
      gl.UNSIGNED_SHORT,
      0
    );
  } else {
    gl.drawElements(
      gl.TRIANGLES,
      circleIndexBuf.numItems,
      gl.UNSIGNED_SHORT,
      0
    );
  }
}
////////////////////////////////////////////////////////////////////////
function drawSky() {
  mat4.identity(mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0, 0, 0, 1];
  mMatrix = mat4.translate(mMatrix, [0, 0.5, 0]);
  mMatrix = mat4.scale(mMatrix, [2, 1, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawLand() {
  mat4.identity(mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0, 0.8784, 0.451, 1];
  mMatrix = mat4.translate(mMatrix, [0, -0.5, 0]);
  mMatrix = mat4.scale(mMatrix, [2, 1, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.3529, 0.6588, 0.1765, 1];
  mMatrix = mat4.translate(mMatrix, [0.42, -0.87, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(49), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [2.2, 2, 2]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawMountain(mMatrix, flag) {
  color = [0.483, 0.371, 0.312, 1];
  if(flag) drawTriangle(color, mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0.5712, 0.472, 0.34, 1];
  mMatrix = mat4.translate(mMatrix, [0.065, 0, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(7), [0, 0, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawRiver() {
  mat4.identity(mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0.17, 0.38, 0.96, 1];
  mMatrix = mat4.translate(mMatrix, [0, -0.15, 0]);
  mMatrix = mat4.scale(mMatrix, [2, 0.25, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [1, 1, 1, 1];
  mMatrix = mat4.translate(mMatrix, [-0.7, -0.15, 0]);
  mMatrix = mat4.scale(mMatrix, [0.3, 0.0025, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [1, 1, 1, 1];
  mMatrix = mat4.translate(mMatrix, [0, -0.07, 0]);
  mMatrix = mat4.scale(mMatrix, [0.3, 0.0025, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [1, 1, 1, 1];
  mMatrix = mat4.translate(mMatrix, [0.68, -0.25, 0]);
  mMatrix = mat4.scale(mMatrix, [0.3, 0.0025, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawMoon(mMatrix) {
  pushMatrix(matrixStack, mMatrix);
  color = [1, 1, 1, 1];

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.scale(mMatrix, [0.13, 0.13, 0.13]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.rotate(mMatrix, degToRad(45), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.33, 0.007, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.rotate(mMatrix, degToRad(90), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.33, 0.007, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.rotate(mMatrix, degToRad(135), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.33, 0.007, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.rotate(mMatrix, degToRad(180), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.33, 0.007, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  mMatrix = popMatrix(matrixStack);
}

function drawClouds() {
  mat4.identity(mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0.7, 0.7, 0.7, 1];
  mMatrix = mat4.translate(mMatrix, [-0.82, 0.5, 0]);
  mMatrix = mat4.scale(mMatrix, [0.22, 0.13, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [1, 1, 1, 1];
  mMatrix = mat4.translate(mMatrix, [-0.57, 0.47, 0]);
  mMatrix = mat4.scale(mMatrix, [0.18, 0.1, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.8, 0.8, 0.8, 1];
  mMatrix = mat4.translate(mMatrix, [-0.35, 0.46, 0]);
  mMatrix = mat4.scale(mMatrix, [0.12, 0.07, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawBush(xShift, yShift, Scale) {
  mat4.identity(mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0, 0.4, 0, 0.9];
  mMatrix = mat4.translate(mMatrix, [
    0.12 * Scale + xShift,
    -0.02 * Scale + yShift,
    0,
  ]);
  mMatrix = mat4.scale(mMatrix, [0.06 * Scale, 0.05 * Scale, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0, 0.62, 0, 0.9];
  mMatrix = mat4.translate(mMatrix, [
    -0.14 * Scale + xShift,
    -0.01 * Scale + yShift,
    0,
  ]);
  mMatrix = mat4.scale(mMatrix, [0.08 * Scale, 0.06 * Scale, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0, 0.55, 0, 0.9];
  mMatrix = mat4.translate(mMatrix, [xShift, yShift, 0]);
  mMatrix = mat4.scale(mMatrix, [0.11 * Scale, 0.08 * Scale, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawHouse() {
  mat4.identity(mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0.89, 0.89, 0.89, 1];
  mMatrix = mat4.translate(mMatrix, [-0.625, -0.55, 0]);
  mMatrix = mat4.scale(mMatrix, [0.45, 0.25, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.93, 0.356, 0.164, 1];
  mMatrix = mat4.translate(mMatrix, [-0.625, -0.35, 0]);
  mMatrix = mat4.scale(mMatrix, [0.35, 0.22, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.93, 0.356, 0.164, 1];
  mMatrix = mat4.translate(mMatrix, [-0.8, -0.35, 0]);
  mMatrix = mat4.scale(mMatrix, [0.23, 0.22, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.93, 0.356, 0.164, 1];
  mMatrix = mat4.translate(mMatrix, [-0.45, -0.35, 0]);
  mMatrix = mat4.scale(mMatrix, [0.23, 0.22, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.87, 0.71, 0.235, 1];
  mMatrix = mat4.translate(mMatrix, [-0.485, -0.525, 0]);
  mMatrix = mat4.scale(mMatrix, [0.07, 0.07, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.87, 0.71, 0.235, 1];
  mMatrix = mat4.translate(mMatrix, [-0.765, -0.525, 0]);
  mMatrix = mat4.scale(mMatrix, [0.07, 0.07, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.87, 0.71, 0.235, 1];
  mMatrix = mat4.translate(mMatrix, [-0.625, -0.61, 0]);
  mMatrix = mat4.scale(mMatrix, [0.07, 0.13, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawVehicle() {
  mat4.identity(mMatrix);

  pushMatrix(matrixStack, mMatrix);
  color = [0.11, 0.28, 0.7, 1];
  mMatrix = mat4.translate(mMatrix, [-0.56, -0.76, 0]);
  mMatrix = mat4.scale(mMatrix, [0.16, 0.09, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.4, 0.38, 0.4, 1];
  mMatrix = mat4.translate(mMatrix, [-0.66, -0.88, 0]);
  mMatrix = mat4.scale(mMatrix, [0.04, 0.04, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.48, 0.5, 0.5, 1];
  mMatrix = mat4.translate(mMatrix, [-0.66, -0.88, 0]);
  mMatrix = mat4.scale(mMatrix, [0.03, 0.03, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.4, 0.38, 0.4, 1];
  mMatrix = mat4.translate(mMatrix, [-0.46, -0.88, 0]);
  mMatrix = mat4.scale(mMatrix, [0.04, 0.04, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.48, 0.5, 0.5, 1];
  mMatrix = mat4.translate(mMatrix, [-0.46, -0.88, 0]);
  mMatrix = mat4.scale(mMatrix, [0.03, 0.03, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.8, 0.8, 0.9, 1];
  mMatrix = mat4.translate(mMatrix, [-0.56, -0.76, 0]);
  mMatrix = mat4.scale(mMatrix, [0.22, 0.09, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.22, 0.5, 0.87, 1];
  mMatrix = mat4.translate(mMatrix, [-0.56, -0.82, 0]);
  mMatrix = mat4.scale(mMatrix, [0.37, 0.09, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.22, 0.5, 0.87, 1];
  mMatrix = mat4.translate(mMatrix, [-0.745, -0.82, 0]);
  mMatrix = mat4.scale(mMatrix, [0.1, 0.09, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.22, 0.5, 0.87, 1];
  mMatrix = mat4.translate(mMatrix, [-0.375, -0.82, 0]);
  mMatrix = mat4.scale(mMatrix, [0.1, 0.09, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawTree(mMatrix) {
  pushMatrix(matrixStack, mMatrix);
  color = [0.47, 0.3, 0.3, 1];
  mMatrix = mat4.translate(mMatrix, [0, -0.75, 0]);
  mMatrix = mat4.scale(mMatrix, [0.1, 0.65, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.0, 0.549, 0.263, 1.0];
  mMatrix = mat4.translate(mMatrix, [0, -0.2, 0]);
  mMatrix = mat4.scale(mMatrix, [0.9, 0.6, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.25490196, 0.65882353, 0.2627451, 1.0];
  mMatrix = mat4.translate(mMatrix, [0, -0.1, 0]);
  mMatrix = mat4.scale(mMatrix, [0.9, 0.6, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.35294118, 0.76470588, 0.25882353, 1.0];
  mMatrix = mat4.scale(mMatrix, [0.9, 0.6, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawWindMillStand(mMatrix) {
  pushMatrix(matrixStack, mMatrix);
  color = [0.2, 0.2, 0.2, 1];
  mMatrix = mat4.translate(mMatrix, [0, -0.27, 0]);
  mMatrix = mat4.scale(mMatrix, [0.03, 0.5, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawWindMill(mMatrix) {
  pushMatrix(matrixStack, mMatrix);
  color = [0.7, 0.7, 0.22, 1];
  mMatrix = mat4.translate(mMatrix, [0.1, 0, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(90), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.06, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.7, 0.7, 0.22, 1];
  mMatrix = mat4.translate(mMatrix, [0, -0.1, 0]);
  mMatrix = mat4.scale(mMatrix, [0.06, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.7, 0.7, 0.22, 1];
  mMatrix = mat4.translate(mMatrix, [0, 0.1, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(180), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.06, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.7, 0.7, 0.22, 1];
  mMatrix = mat4.translate(mMatrix, [-0.1, 0, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(270), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.06, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0, 0, 0, 1];
  mMatrix = mat4.scale(mMatrix, [0.03, 0.03, 1]);
  drawCircle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawBoat(mMatrix, mastColor) {
  pushMatrix(matrixStack, mMatrix);
  color = [0.15, 0.15, 0.15, 1];
  mMatrix = mat4.translate(mMatrix, [0, 0.2, 0]);
  mMatrix = mat4.scale(mMatrix, [0.02, 0.4, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0, 0.2, 0.35, 1];
  mMatrix = mat4.translate(mMatrix, [-0.1, 0.2, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(150), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.01, 0.4, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.135, 0.225, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(270), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.3, 0.25, 1]);
  drawTriangle(mastColor, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.8, 0.8, 0.8, 1];
  mMatrix = mat4.scale(mMatrix, [0.4, 0.1, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.8, 0.8, 0.8, 1];
  mMatrix = mat4.translate(mMatrix, [-0.2, 0, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(180), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.1, 0.1, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.8, 0.8, 0.8, 1];
  mMatrix = mat4.translate(mMatrix, [0.2, 0, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(180), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.1, 0.1, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

function drawStar(mMatrix) {
  color = [1, 1, 1, 1];

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.scale(mMatrix, [0.05, 0.05, 1]);
  drawSquare(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0.15, 0, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(270), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.05, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0, 0.15, 0]);
  mMatrix = mat4.scale(mMatrix, [0.05, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [0, -0.15, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(180), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.05, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  mMatrix = mat4.translate(mMatrix, [-0.15, 0, 0]);
  mMatrix = mat4.rotate(mMatrix, degToRad(90), [0, 0, 1]);
  mMatrix = mat4.scale(mMatrix, [0.05, 0.3, 1]);
  drawTriangle(color, mMatrix);
  mMatrix = popMatrix(matrixStack);
}

////////////////////////////////////////////////////////////////////////
function drawScene() {
  gl.viewport(0, 0, gl.viewportWidth, gl.viewportHeight);

  // stop the current loop of animation
  if (animation) {
    window.cancelAnimationFrame(animation);
  }

  var animate = function () {
    gl.clearColor(1, 1, 1, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    mat4.identity(mMatrix);

    drawSky();

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [-0.65, 0.06, 0]);
    mMatrix = mat4.scale(mMatrix, [1.1, 0.25, 1]);
    drawMountain(mMatrix, true);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.66, 0.03, 0]);
    mMatrix = mat4.scale(mMatrix, [1.3, 0.25, 1]);
    mMatrix = mat4.rotate(mMatrix, degToRad(-7), [0, 0, 1]);
    drawMountain(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0, 0.07, 0]);
    mMatrix = mat4.scale(mMatrix, [1.4, 0.4, 1]);
    drawMountain(mMatrix, true);
    mMatrix = popMatrix(matrixStack);

    drawLand();
    drawRiver();

    moon_angle = (moon_angle + 1) % 360;
    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [-0.6, 0.78, 0]);
    mMatrix = mat4.rotate(mMatrix, degToRad(moon_angle), [0, 0, 1]);
    drawMoon(mMatrix);
    mMatrix = popMatrix(matrixStack);

    if (starFlag == 1) starScale += 0.03;
    else starScale -= 0.03;

    if (starScale >= 0.51) starFlag = 0;
    if (starScale <= 0) starFlag = 1;

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.3, 0.75, 0]);
    mMatrix = mat4.scale(mMatrix, [
      0.2 * (starScale + 1),
      0.2 * (starScale + 1),
      0.25 * (starScale + 1),
    ]);
    drawStar(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [-0.25, 0.65, 0]);
    mMatrix = mat4.scale(mMatrix, [
      0.125 * (starScale + 1),
      0.125 * (starScale + 1),
      0.125 * (starScale + 1),
    ]);
    drawStar(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [-0.075, 0.6, 0]);
    mMatrix = mat4.scale(mMatrix, [
      0.125 * (starScale + 1),
      0.125 * (starScale + 1),
      0.125 * (starScale + 1),
    ]);
    drawStar(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [-0.13, 0.45, 0]);
    mMatrix = mat4.scale(mMatrix, [
      0.075 * (starScale + 1),
      0.075 * (starScale + 1),
      0.075 * (starScale + 1),
    ]);
    drawStar(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.5, 0.9, 0]);
    mMatrix = mat4.scale(mMatrix, [
      0.075 * (starScale + 1),
      0.075 * (starScale + 1),
      0.075 * (starScale + 1),
    ]);
    drawStar(mMatrix);
    mMatrix = popMatrix(matrixStack);

    drawClouds();

    drawBush(-0.3, -0.58, 1);
    drawBush(-0.9, -0.62, 0.7);
    drawBush(-0.17, -1.03, 1.6);
    drawBush(1, -0.45, 1.2);

    drawHouse();
    drawVehicle();

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.75, 0.4, 0]);
    mMatrix = mat4.scale(mMatrix, [0.38, 0.38, 0.38]);
    drawTree(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.48, 0.47, 0]);
    mMatrix = mat4.scale(mMatrix, [0.45, 0.45, 0.45]);
    drawTree(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.26, 0.36, 0]);
    mMatrix = mat4.scale(mMatrix, [0.35, 0.35, 0.35]);
    drawTree(mMatrix);
    mMatrix = popMatrix(matrixStack);

    if (boat_1_dist >= 0.9) boat_1_flag = 0;
    if (boat_1_dist <= -0.9) boat_1_flag = 1;

    if (boat_1_flag == 1) boat_1_dist += 0.003;
    else boat_1_dist -= 0.003;

    if (boat_2_dist >= 0.7) boat_2_flag = 0;
    if (boat_2_dist <= -0.7) boat_2_flag = 1;

    if (boat_2_flag == 1) boat_2_dist += 0.003;
    else boat_2_dist -= 0.003;

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [boat_1_dist, -0.075, 0]);
    mMatrix = mat4.scale(mMatrix, [0.45, 0.45, 0.45]);
    drawBoat(mMatrix, [0.5, 0, 0.6, 1]);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [boat_2_dist, -0.15, 0]);
    mMatrix = mat4.scale(mMatrix, [0.7, 0.7, 0.75]);
    drawBoat(mMatrix, [0.9, 0.2, 0.14, 1]);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.44, 0.01, 0]);
    mMatrix = mat4.scale(mMatrix, [0.65, 0.65, 0.65]);
    drawWindMillStand(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.65, 0.01, 0]);
    mMatrix = mat4.scale(mMatrix, [0.95, 0.95, 0.85]);
    drawWindMillStand(mMatrix);
    mMatrix = popMatrix(matrixStack);

    wind_mill_angle = (wind_mill_angle + 3) % 360;

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.44, 0.01, 0]);
    mMatrix = mat4.rotate(mMatrix, degToRad(360 - wind_mill_angle), [0, 0, 1]);
    mMatrix = mat4.scale(mMatrix, [0.65, 0.65, 0.65]);
    drawWindMill(mMatrix);
    mMatrix = popMatrix(matrixStack);

    pushMatrix(matrixStack, mMatrix);
    mMatrix = mat4.translate(mMatrix, [0.65, 0.01, 0]);
    mMatrix = mat4.rotate(
      mMatrix,
      degToRad((360 - (wind_mill_angle + 5)) % 360),
      [0, 0, 1]
    );
    mMatrix = mat4.scale(mMatrix, [0.95, 0.95, 0.85]);
    drawWindMill(mMatrix);
    mMatrix = popMatrix(matrixStack);

    animation = window.requestAnimationFrame(animate);
  };

  animate();
}

function changeView(newView) {
  view = newView;
}

// This is the entry point from the html
function webGLStart() {
  var canvas = document.getElementById("animation");
  initGL(canvas);
  shaderProgram = initShaders();

  //get locations of attributes declared in the vertex shader
  const aPositionLocation = gl.getAttribLocation(shaderProgram, "aPosition");

  uMMatrixLocation = gl.getUniformLocation(shaderProgram, "uMMatrix");

  //enable the attribute arrays
  gl.enableVertexAttribArray(aPositionLocation);

  uColorLoc = gl.getUniformLocation(shaderProgram, "color");

  initSquareBuffer();
  initTriangleBuffer();
  initCircleBuffer();

  drawScene();
}

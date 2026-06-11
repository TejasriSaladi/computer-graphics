class WebGLRenderer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.gl = null;
    this.matrixStack = [];
    this.fbo = null;

    this.attributeLocations = {
      position: null,
      normal: null,
      texCoord: null,
    };

    this.uniformLocations = {
      vMatrix: null,
      mMatrix: null,
      pMatrix: null,
      lMatrix: null,
      eyePos: null,
      lightPosition: null,
      lightColor: null,
      objColor: null,
      texture2D: null,
    };

    this.buffers = {
      teapot: {
        position: null,
        normal: null,
        index: null,
        texture: null,
      },
      cube: {
        position: null,
        index: null,
        normal: null,
        tex: null,
      },
      sphere: {
        position: null,
        index: null,
        normal: null,
        tex: null,
      },
    };

    this.sphereData = {
      verts: [],
      indicies: [],
      normals: [],
      texCoords: [],
    };

    this.sceneParams = {
      dist: 3.0,
      lightPosition: [2.0, 4.0, -3.0],
      lightColor: [1.0, 1.0, 1.0, 1.0],
      eyePos: [0.0, 1.0, 3.0],
      coi: [0.0, 0.0, 0.0],
      viewUp: [0.0, 1.0, 0.0],
      degree: 0.0,
      move: false,
      animationFrame: null,
      angle: 0.0,
      depthTextureSize: 2048,
      depthTexture: null,
      work: false,
    };

    this.matrices = {
      v: mat4.create(),
      l: mat4.create(),
      m: mat4.create(),
      p: mat4.create(),
    };

    this.jsonUrl = "./teapot.json";
    this.shaderPrograms = {
      main: null,
      shadow: null,
    };

    this.shaders = {
      vertexMain: `#version 300 es
in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;
uniform mat4 uLMatrix;
uniform vec3 uLightPosition;

out vec3 PosEyeSpace;
out vec3 normalEyeSpace;
out vec3 EyeLightPos;
out vec4 shadowTexCoords;

void main() {
    mat4 projectionModelView = uPMatrix * uVMatrix * uMMatrix;
    gl_Position =  projectionModelView * vec4(aPosition, 1.0);

    PosEyeSpace = (uVMatrix * uMMatrix * vec4(aPosition, 1.0)).xyz;
    EyeLightPos = (uVMatrix * vec4(uLightPosition, 1.0)).xyz;
    normalEyeSpace = normalize(transpose(inverse(mat3(uVMatrix * uMMatrix))) * aNormal);

    mat4 TextureTransformMat = mat4(0.5, 0.0, 0.0, 0.0,
                                    0.0, 0.5, 0.0, 0.0,
                                    0.0, 0.0, 0.5, 0.0,
                                    0.5, 0.5, 0.5, 1.0);

    mat4 lightprojectionModelView = TextureTransformMat * uPMatrix * uLMatrix * uMMatrix;

    shadowTexCoords = (lightprojectionModelView * vec4(aPosition, 1.0));
}`,

      fragMain: `#version 300 es
precision highp float;

in vec3 EyeLightPos;
in vec3 normalEyeSpace;
in vec3 PosEyeSpace;
in vec4 shadowTexCoords;

out vec4 fragColor;

uniform vec4 uLightColor;
uniform vec4 uobjColor;
uniform vec3 eyePos;
uniform sampler2D uTexture2D;

void main() {
    vec3 projectedTexCoords = shadowTexCoords.xyz / shadowTexCoords.w;

    float currentDepth = projectedTexCoords.z;

    float TexDepth = texture(uTexture2D, projectedTexCoords.xy).r;
    float shadow = (currentDepth - 0.00012) > TexDepth ? 0.1 : 1.0;

    vec3 L = normalize(EyeLightPos - PosEyeSpace);
    vec3 V = normalize(-PosEyeSpace);
    vec3 R = normalize(reflect(-L, normalEyeSpace));
    
    vec4 diffuse = uobjColor * max(dot(normalEyeSpace, L), 0.0);
    vec4 specular = uLightColor * pow(max(dot(R, V), 0.0), 40.0);

    fragColor = 0.4 * uobjColor + shadow * (diffuse + specular);
    fragColor.a = 1.0;
}`,

      vertexShadow: `#version 300 es
in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;
uniform mat4 uLMatrix;
uniform vec3 uLightPosition;

void main() {
    gl_Position =  uPMatrix * uLMatrix * uMMatrix * vec4(aPosition, 1.0);
    gl_PointSize = 1.0;
}`,

      fragShadow: `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec4 uLightColor;
uniform vec4 uobjColor;
uniform vec3 eyePos;
uniform sampler2D uTexture2D;

void main() {
    fragColor = uobjColor;
}`,
    };

    this.lightSlider = document.getElementById("slider");
    this.animationCheckbox = document.getElementById("check_box");
  }

  initGl() {
    try {
      this.gl = this.canvas.getContext("webgl2");
      this.gl.viewportWidth = this.canvas.width;
      this.gl.viewportHeight = this.canvas.height;
    } catch (e) {}
    if (!this.gl) {
      alert("WebGL initialization failed");
    }
  }

  degToRad = (degrees) => (degrees * Math.PI) / 180;

  pushMatrix = (m) => {
    // Compatible with glMatrix 0.9.5: manual deep copy
    var copy = mat4.create();
    copy[0] = m[0];
    copy[1] = m[1];
    copy[2] = m[2];
    copy[3] = m[3];
    copy[4] = m[4];
    copy[5] = m[5];
    copy[6] = m[6];
    copy[7] = m[7];
    copy[8] = m[8];
    copy[9] = m[9];
    copy[10] = m[10];
    copy[11] = m[11];
    copy[12] = m[12];
    copy[13] = m[13];
    copy[14] = m[14];
    copy[15] = m[15];
    this.matrixStack.push(copy);
  };

  popMatrix = () => {
    if (this.matrixStack.length > 0) return this.matrixStack.pop();
    console.log("stack has no matrix to pop!");
    return null;
  };

  createShader = (type, source) => {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      alert(this.gl.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  };

  initShaderProgram = (vertexSource, fragSource) => {
    const program = this.gl.createProgram();
    const vertexShader = this.createShader(this.gl.VERTEX_SHADER, vertexSource);
    const fragShader = this.createShader(this.gl.FRAGMENT_SHADER, fragSource);

    this.gl.attachShader(program, vertexShader);
    this.gl.attachShader(program, fragShader);
    this.gl.linkProgram(program);

    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      console.log(this.gl.getShaderInfoLog(vertexShader));
      console.log(this.gl.getShaderInfoLog(fragShader));
    }

    this.gl.useProgram(program);
    return program;
  };

  loadJsonModel = async () => {
    try {
      const response = await fetch(this.jsonUrl);
      const objData = await response.json();
      this.processTeapotModel(objData);
      this.drawScenePass1();
    } catch (error) {
      console.error("Failed to load JSON model:", error);
    }
  };

  processTeapotModel(objData) {
    const gl = this.gl;

    this.buffers.teapot.position = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.teapot.position);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(objData.vertexPositions),
      gl.STATIC_DRAW
    );
    this.buffers.teapot.position.itemSize = 3;
    this.buffers.teapot.position.numItems = objData.vertexPositions.length / 3;

    this.buffers.teapot.normal = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.teapot.normal);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(objData.vertexNormals),
      gl.STATIC_DRAW
    );
    this.buffers.teapot.normal.itemSize = 3;
    this.buffers.teapot.normal.numItems = objData.vertexNormals.length / 3;

    this.buffers.teapot.texture = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.teapot.texture);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(objData.vertexTextureCoords),
      gl.STATIC_DRAW
    );
    this.buffers.teapot.texture.itemSize = 2;
    this.buffers.teapot.texture.numItems =
      objData.vertexTextureCoords.length / 2;

    this.buffers.teapot.index = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.teapot.index);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint32Array(objData.indices),
      gl.STATIC_DRAW
    );
    this.buffers.teapot.index.itemSize = 1;
    this.buffers.teapot.index.numItems = objData.indices.length;
  }

  generateSphere(nslices = 50, nstacks = 50, radius = 1.0) {
    const verts = (this.sphereData.verts = []);
    const normals = (this.sphereData.normals = []);
    const texCoords = (this.sphereData.texCoords = []);
    const indicies = (this.sphereData.indicies = []);

    for (let i = 0; i <= nslices; i++) {
      const angle = (i * Math.PI) / nslices;
      const comp1 = Math.sin(angle);
      const comp2 = Math.cos(angle);

      for (let j = 0; j <= nstacks; j++) {
        const phi = (j * 2 * Math.PI) / nstacks;
        const comp3 = Math.sin(phi);
        const comp4 = Math.cos(phi);

        const x = comp4 * comp1;
        const y = comp2;
        const z = comp3 * comp1;
        const u = 1 - j / nstacks;
        const v = 1 - i / nslices;

        verts.push(radius * x, radius * y, radius * z);
        normals.push(x, y, z);
        texCoords.push(u, v);
      }
    }

    for (let i = 0; i < nslices; i++) {
      for (let j = 0; j < nstacks; j++) {
        const id1 = i * (nstacks + 1) + j;
        const id2 = id1 + nstacks + 1;

        indicies.push(id1, id2, id1 + 1);
        indicies.push(id2, id2 + 1, id1 + 1);
      }
    }
  }

  initSphereBuffer() {
    this.generateSphere();
    const gl = this.gl;

    this.buffers.sphere.position = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.sphere.position);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(this.sphereData.verts),
      gl.STATIC_DRAW
    );
    this.buffers.sphere.position.itemSize = 3;
    this.buffers.sphere.position.numItems = this.sphereData.verts.length / 3;

    this.buffers.sphere.index = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.sphere.index);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint32Array(this.sphereData.indicies),
      gl.STATIC_DRAW
    );
    this.buffers.sphere.index.itemSize = 1;
    this.buffers.sphere.index.numItems = this.sphereData.indicies.length;

    this.buffers.sphere.normal = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.sphere.normal);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(this.sphereData.normals),
      gl.STATIC_DRAW
    );
    this.buffers.sphere.normal.itemSize = 3;
    this.buffers.sphere.normal.numItems = this.sphereData.normals.length / 3;

    this.buffers.sphere.tex = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.sphere.tex);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(this.sphereData.texCoords),
      gl.STATIC_DRAW
    );
    this.buffers.sphere.tex.itemSize = 2;
    this.buffers.sphere.tex.numItems = this.sphereData.texCoords.length / 2;
  }

  initCubeBuffer() {
    const gl = this.gl;
    const vertices = [
      -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5, -0.5,
      -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5,
      -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, -0.5,
      0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
      0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, -0.5, -0.5, -0.5, -0.5, 0.5,
      -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
    ];
    this.buffers.cube.position = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cube.position);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    this.buffers.cube.position.itemSize = 3;
    this.buffers.cube.position.numItems = vertices.length / 3;

    const normals = [
      0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
      -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0, 0.0,
      1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
      0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
      0.0, 1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
      0.0, 0.0,
    ];
    this.buffers.cube.normal = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cube.normal);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
    this.buffers.cube.normal.itemSize = 3;
    this.buffers.cube.normal.numItems = normals.length / 3;

    const texCoords = [
      0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0,
      1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0,
      0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0,
      1.0, 0.0, 1.0,
    ];
    this.buffers.cube.tex = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cube.tex);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(texCoords), gl.STATIC_DRAW);
    this.buffers.cube.tex.itemSize = 2;
    this.buffers.cube.tex.numItems = texCoords.length / 2;

    const indices = [
      0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12,
      14, 15, 16, 17, 18, 16, 18, 19, 20, 21, 22, 20, 22, 23,
    ];
    this.buffers.cube.index = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.cube.index);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array(indices),
      gl.STATIC_DRAW
    );
    this.buffers.cube.index.itemSize = 1;
    this.buffers.cube.index.numItems = indices.length;
  }

  initDepthFbo() {
    const gl = this.gl;
    this.sceneParams.depthTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sceneParams.depthTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      this.sceneParams.depthTextureSize,
      this.sceneParams.depthTextureSize,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    this.fbo.width = this.sceneParams.depthTextureSize;
    this.fbo.height = this.sceneParams.depthTextureSize;
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      this.sceneParams.depthTexture,
      0
    );

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      console.log("GL_FRAMEBUFFER_COMPLETE failed, CANNOT use FBO");
    }
  }

  bindAttributesAndUniforms() {
    const gl = this.gl;
    gl.enableVertexAttribArray(this.attributeLocations.position);
    gl.enableVertexAttribArray(this.attributeLocations.normal);
    gl.enableVertexAttribArray(this.attributeLocations.texCoord);
  }

  drawMesh(buffers, color, indexType = this.gl.UNSIGNED_INT) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.position);
    gl.vertexAttribPointer(
      this.attributeLocations.position,
      buffers.position.itemSize,
      gl.FLOAT,
      false,
      0,
      0
    );

    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.normal);
    gl.vertexAttribPointer(
      this.attributeLocations.normal,
      buffers.normal.itemSize,
      gl.FLOAT,
      false,
      0,
      0
    );

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.index);

    gl.uniformMatrix4fv(this.uniformLocations.mMatrix, false, this.matrices.m);
    gl.uniformMatrix4fv(this.uniformLocations.vMatrix, false, this.matrices.v);
    gl.uniformMatrix4fv(this.uniformLocations.pMatrix, false, this.matrices.p);
    gl.uniformMatrix4fv(this.uniformLocations.lMatrix, false, this.matrices.l);

    gl.uniform3fv(this.uniformLocations.eyePos, this.sceneParams.eyePos);
    gl.uniform3fv(
      this.uniformLocations.lightPosition,
      this.sceneParams.lightPosition
    );

    gl.uniform4fv(
      this.uniformLocations.lightColor,
      this.sceneParams.lightColor
    );
    gl.uniform4fv(this.uniformLocations.objColor, color);

    gl.drawElements(gl.TRIANGLES, buffers.index.numItems, indexType, 0);
  }

  drawTeapot() {
    this.pushMatrix(this.matrices.m);
    mat4.translate(this.matrices.m, [-0.18, -0.1, 0.8]);
    mat4.scale(this.matrices.m, [0.05, 0.05, 0.05]);
    const color = [0.2039, 0.8078, 0.4, 1.0];
    this.drawMesh(this.buffers.teapot, color, this.gl.UNSIGNED_INT);
    this.matrices.m = this.popMatrix();
  }

  drawPlank() {
    this.pushMatrix(this.matrices.m);
    mat4.translate(this.matrices.m, [0.0, -0.5, 0.0]);
    mat4.scale(this.matrices.m, [3.0, 0.01, 3.0]);
    const color = [0.3, 0.3, 0.3, 1.0];
    this.drawMesh(this.buffers.cube, color, this.gl.UNSIGNED_SHORT);
    this.matrices.m = this.popMatrix();
  }

  drawSphereObj() {
    this.pushMatrix(this.matrices.m);
    mat4.translate(this.matrices.m, [0.6, -0.25, -0.39]);
    mat4.scale(this.matrices.m, [0.3, 0.3, 0.3]);
    const color = [0.01, 0.33, 0.5, 1.0];
    this.drawMesh(this.buffers.sphere, color, this.gl.UNSIGNED_INT);
    this.matrices.m = this.popMatrix();
  }

  setupPass1() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(
      0,
      0,
      this.sceneParams.depthTextureSize,
      this.sceneParams.depthTextureSize
    );
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    this.shaderPrograms.shadow = this.initShaderProgram(
      this.shaders.vertexShadow,
      this.shaders.fragShadow
    );

    this.attributeLocations.position = gl.getAttribLocation(
      this.shaderPrograms.shadow,
      "aPosition"
    );
    this.attributeLocations.normal = gl.getAttribLocation(
      this.shaderPrograms.shadow,
      "aNormal"
    );
    this.attributeLocations.texCoord = gl.getAttribLocation(
      this.shaderPrograms.shadow,
      "aTexCoords"
    );

    this.uniformLocations.mMatrix = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "uMMatrix"
    );
    this.uniformLocations.pMatrix = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "uPMatrix"
    );
    this.uniformLocations.vMatrix = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "uVMatrix"
    );
    this.uniformLocations.lMatrix = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "uLMatrix"
    );

    this.uniformLocations.eyePos = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "eyePos"
    );
    this.uniformLocations.lightPosition = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "uLightPosition"
    );
    this.uniformLocations.lightColor = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "uLightColor"
    );
    this.uniformLocations.objColor = gl.getUniformLocation(
      this.shaderPrograms.shadow,
      "uobjColor"
    );

    this.bindAttributesAndUniforms();

    mat4.identity(this.matrices.m);
    mat4.identity(this.matrices.v);
    mat4.lookAt(
      this.sceneParams.eyePos,
      this.sceneParams.coi,
      this.sceneParams.viewUp,
      this.matrices.v
    );

    mat4.identity(this.matrices.l);
    mat4.lookAt(
      this.sceneParams.lightPosition,
      this.sceneParams.coi,
      this.sceneParams.viewUp,
      this.matrices.l
    );

    mat4.identity(this.matrices.p);
    mat4.perspective(50, 1.0, 0.1, 1000, this.matrices.p);

    this.pushMatrix(this.matrices.m);
    mat4.translate(this.matrices.m, [-0.18, -0.1, -0.25]);
    this.drawTeapot();
    this.matrices.m = this.popMatrix();

    this.drawPlank();
    this.drawSphereObj();
  }

  setupPass2() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.gl.viewportWidth, this.gl.viewportHeight);
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    this.shaderPrograms.main = this.initShaderProgram(
      this.shaders.vertexMain,
      this.shaders.fragMain
    );

    this.attributeLocations.position = gl.getAttribLocation(
      this.shaderPrograms.main,
      "aPosition"
    );
    this.attributeLocations.normal = gl.getAttribLocation(
      this.shaderPrograms.main,
      "aNormal"
    );
    this.attributeLocations.texCoord = gl.getAttribLocation(
      this.shaderPrograms.main,
      "aTexCoords"
    );

    this.uniformLocations.mMatrix = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uMMatrix"
    );
    this.uniformLocations.pMatrix = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uPMatrix"
    );
    this.uniformLocations.vMatrix = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uVMatrix"
    );
    this.uniformLocations.lMatrix = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uLMatrix"
    );

    this.uniformLocations.eyePos = gl.getUniformLocation(
      this.shaderPrograms.main,
      "eyePos"
    );
    this.uniformLocations.lightPosition = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uLightPosition"
    );
    this.uniformLocations.lightColor = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uLightColor"
    );
    this.uniformLocations.objColor = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uobjColor"
    );
    this.uniformLocations.texture2D = gl.getUniformLocation(
      this.shaderPrograms.main,
      "uTexture2D"
    );

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneParams.depthTexture);
    gl.uniform1i(this.uniformLocations.texture2D, 0);

    this.bindAttributesAndUniforms();

    if (this.sceneParams.animationFrame) {
      cancelAnimationFrame(this.sceneParams.animationFrame);
    }

    const animate = () => {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      mat4.identity(this.matrices.m);
      mat4.identity(this.matrices.v);
      mat4.lookAt(
        this.sceneParams.eyePos,
        this.sceneParams.coi,
        this.sceneParams.viewUp,
        this.matrices.v
      );
      mat4.lookAt(
        this.sceneParams.lightPosition,
        this.sceneParams.coi,
        this.sceneParams.viewUp,
        this.matrices.l
      );
      mat4.identity(this.matrices.p);
      mat4.perspective(
        50,
        gl.viewportWidth / gl.viewportHeight,
        0.1,
        1000,
        this.matrices.p
      );

      this.sceneParams.eyePos = [
        -3 * Math.sin(this.degToRad(this.sceneParams.degree)),
        1.0,
        3 * Math.cos(this.degToRad(this.sceneParams.degree)),
      ];
      if (this.sceneParams.move) {
        this.sceneParams.degree += 0.3;
        if (this.sceneParams.degree >= 360.0) this.sceneParams.degree = 0.0;
      }

      this.pushMatrix(this.matrices.m);
      mat4.translate(this.matrices.m, [-0.18, -0.1, -0.25]);
      this.drawTeapot();
      this.matrices.m = this.popMatrix();
      this.drawPlank();
      this.drawSphereObj();

      this.sceneParams.animationFrame = requestAnimationFrame(animate);
    };

    animate();
  }

  drawScenePass1() {
    this.setupPass1();
    this.setupPass2();
  }

  handleLightSliderChange = () => {
    this.sceneParams.lightPosition = [parseFloat(this.lightSlider.value), 4, 2];
    this.drawScenePass1();
  };

  handleToggleAnimation = () => {
    this.sceneParams.move = !this.sceneParams.move;
  };

  start() {
    this.initGl();
    this.initSphereBuffer();
    this.initCubeBuffer();
    this.initDepthFbo();
    this.loadJsonModel();

    this.lightSlider.addEventListener("input", this.handleLightSliderChange);
    this.animationCheckbox.addEventListener(
      "change",
      this.handleToggleAnimation
    );
  }
}

const renderer = new WebGLRenderer("mapping");
renderer.start();
